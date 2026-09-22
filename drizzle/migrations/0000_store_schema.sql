-- ===== Roles =====
CREATE TYPE public.app_role AS ENUM ('admin', 'user');

CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  role public.app_role NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.has_role(auth.uid(), 'admin')
$$;

CREATE POLICY "users read own roles" ON public.user_roles FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_admin());

-- ===== Profiles =====
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY,
  email text,
  full_name text,
  mobile text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "profiles select own or admin" ON public.profiles FOR SELECT TO authenticated USING (id = auth.uid() OR public.is_admin());
CREATE POLICY "profiles update own" ON public.profiles FOR UPDATE TO authenticated USING (id = auth.uid()) WITH CHECK (id = auth.uid() AND is_active = (SELECT p.is_active FROM public.profiles p WHERE p.id = auth.uid()));
CREATE POLICY "profiles admin update" ON public.profiles FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END $$;
CREATE TRIGGER profiles_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- New user: create profile; first ever user becomes admin
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, mobile)
  VALUES (NEW.id, NEW.email, NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'mobile')
  ON CONFLICT (id) DO NOTHING;
  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'user') ON CONFLICT DO NOTHING;
  IF NOT EXISTS (SELECT 1 FROM public.user_roles WHERE role = 'admin') THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'admin') ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ===== Catalog =====
CREATE TABLE public.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  subtitle text,
  description text,
  sort_order int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.categories TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.categories TO authenticated;
GRANT ALL ON public.categories TO service_role;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
CREATE POLICY "categories public read" ON public.categories FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "categories admin write" ON public.categories FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE TABLE public.brands (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  name_en text,
  sort_order int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.brands TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.brands TO authenticated;
GRANT ALL ON public.brands TO service_role;
ALTER TABLE public.brands ENABLE ROW LEVEL SECURITY;
CREATE POLICY "brands public read" ON public.brands FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "brands admin write" ON public.brands FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE TABLE public.product_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  label text NOT NULL,
  sort_order int NOT NULL DEFAULT 0
);
GRANT SELECT ON public.product_groups TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.product_groups TO authenticated;
GRANT ALL ON public.product_groups TO service_role;
ALTER TABLE public.product_groups ENABLE ROW LEVEL SECURITY;
CREATE POLICY "groups public read" ON public.product_groups FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "groups admin write" ON public.product_groups FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE TYPE public.product_status AS ENUM ('draft', 'published', 'archived');

CREATE TABLE public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  title text NOT NULL,
  description text,
  category_id uuid NOT NULL REFERENCES public.categories(id) ON DELETE RESTRICT,
  brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE RESTRICT,
  model text,
  vehicle text,
  group_slugs text[] NOT NULL DEFAULT '{}',
  price bigint NOT NULL CHECK (price >= 0),
  compare_at_price bigint CHECK (compare_at_price IS NULL OR compare_at_price >= 0),
  stock int CHECK (stock IS NULL OR stock >= 0),
  sold_count int NOT NULL DEFAULT 0,
  status public.product_status NOT NULL DEFAULT 'draft',
  is_featured boolean NOT NULL DEFAULT false,
  image_path text,
  file_path text,
  file_name text,
  file_size bigint,
  download_limit int NOT NULL DEFAULT 5 CHECK (download_limit > 0),
  download_days int NOT NULL DEFAULT 30 CHECK (download_days > 0),
  search_text text GENERATED ALWAYS AS (lower(coalesce(title,'') || ' ' || coalesce(model,'') || ' ' || coalesce(vehicle,'') || ' ' || coalesce(description,''))) STORED,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_products_list ON public.products (status, category_id, brand_id, created_at DESC);
CREATE INDEX idx_products_groups ON public.products USING gin (group_slugs);
GRANT SELECT ON public.products TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.products TO authenticated;
GRANT ALL ON public.products TO service_role;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
CREATE POLICY "products public read published" ON public.products FOR SELECT TO anon, authenticated USING (status = 'published' OR public.is_admin());
CREATE POLICY "products admin write" ON public.products FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE TRIGGER products_updated_at BEFORE UPDATE ON public.products FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Public-safe view of products (never exposes file_path)
CREATE VIEW public.products_public WITH (security_invoker = true) AS
  SELECT id, slug, title, description, category_id, brand_id, model, vehicle, group_slugs, price, compare_at_price,
         stock, sold_count, status, is_featured, image_path, file_name, file_size, download_limit, download_days, created_at, updated_at
  FROM public.products;
GRANT SELECT ON public.products_public TO anon, authenticated, service_role;

-- ===== Cart & Wishlist =====
CREATE TABLE public.cart_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  quantity int NOT NULL DEFAULT 1 CHECK (quantity > 0 AND quantity <= 10),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, product_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.cart_items TO authenticated;
GRANT ALL ON public.cart_items TO service_role;
ALTER TABLE public.cart_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "cart own" ON public.cart_items FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE TABLE public.wishlist_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, product_id)
);
GRANT SELECT, INSERT, DELETE ON public.wishlist_items TO authenticated;
GRANT ALL ON public.wishlist_items TO service_role;
ALTER TABLE public.wishlist_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "wishlist own" ON public.wishlist_items FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- ===== Coupons =====
CREATE TYPE public.coupon_type AS ENUM ('percent', 'fixed');
CREATE TABLE public.coupons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  type public.coupon_type NOT NULL,
  value bigint NOT NULL CHECK (value > 0),
  min_total bigint NOT NULL DEFAULT 0,
  max_uses int,
  used_count int NOT NULL DEFAULT 0,
  starts_at timestamptz,
  expires_at timestamptz,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.coupons TO authenticated;
GRANT ALL ON public.coupons TO service_role;
ALTER TABLE public.coupons ENABLE ROW LEVEL SECURITY;
CREATE POLICY "coupons admin all" ON public.coupons FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- ===== Orders =====
CREATE TYPE public.order_status AS ENUM ('pending_payment', 'paid', 'cancelled', 'failed');
CREATE SEQUENCE public.order_number_seq START 1000;

CREATE TABLE public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number bigint NOT NULL UNIQUE DEFAULT nextval('public.order_number_seq'),
  user_id uuid NOT NULL,
  status public.order_status NOT NULL DEFAULT 'pending_payment',
  subtotal bigint NOT NULL,
  discount bigint NOT NULL DEFAULT 0,
  total bigint NOT NULL,
  coupon_id uuid REFERENCES public.coupons(id) ON DELETE SET NULL,
  coupon_code text,
  customer_name text NOT NULL,
  customer_email text,
  customer_mobile text NOT NULL,
  note text,
  admin_note text,
  paid_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_orders_user ON public.orders (user_id, created_at DESC);
CREATE INDEX idx_orders_status ON public.orders (status, created_at DESC);
GRANT SELECT, UPDATE ON public.orders TO authenticated;
GRANT ALL ON public.orders TO service_role;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY "orders read own or admin" ON public.orders FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_admin());
CREATE POLICY "orders admin update" ON public.orders FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE TRIGGER orders_updated_at BEFORE UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
  title text NOT NULL,
  unit_price bigint NOT NULL,
  quantity int NOT NULL DEFAULT 1,
  download_count int NOT NULL DEFAULT 0,
  download_limit int NOT NULL DEFAULT 5,
  download_expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_order_items_order ON public.order_items (order_id);
GRANT SELECT ON public.order_items TO authenticated;
GRANT ALL ON public.order_items TO service_role;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "order items read own or admin" ON public.order_items FOR SELECT TO authenticated
  USING (public.is_admin() OR EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_id AND o.user_id = auth.uid()));

CREATE TYPE public.payment_status AS ENUM ('started', 'verified', 'failed');
CREATE TABLE public.payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  gateway text NOT NULL DEFAULT 'zarinpal',
  authority text UNIQUE,
  ref_id text,
  card_pan text,
  amount bigint NOT NULL,
  status public.payment_status NOT NULL DEFAULT 'started',
  raw jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  verified_at timestamptz
);
CREATE INDEX idx_payments_order ON public.payments (order_id);
GRANT SELECT ON public.payments TO authenticated;
GRANT ALL ON public.payments TO service_role;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "payments read own or admin" ON public.payments FOR SELECT TO authenticated
  USING (public.is_admin() OR EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_id AND o.user_id = auth.uid()));

CREATE TABLE public.download_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_item_id uuid NOT NULL REFERENCES public.order_items(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  ip text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.download_logs TO authenticated;
GRANT ALL ON public.download_logs TO service_role;
ALTER TABLE public.download_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "download logs admin read" ON public.download_logs FOR SELECT TO authenticated USING (public.is_admin() OR user_id = auth.uid());

-- ===== Site content =====
CREATE TABLE public.contact_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid,
  name text NOT NULL,
  email text,
  mobile text,
  subject text,
  message text NOT NULL,
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, UPDATE, DELETE ON public.contact_messages TO authenticated;
GRANT ALL ON public.contact_messages TO service_role;
ALTER TABLE public.contact_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "messages admin all" ON public.contact_messages FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE TABLE public.faqs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  question text NOT NULL,
  answer text NOT NULL,
  sort_order int NOT NULL DEFAULT 0,
  is_published boolean NOT NULL DEFAULT true
);
GRANT SELECT ON public.faqs TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.faqs TO authenticated;
GRANT ALL ON public.faqs TO service_role;
ALTER TABLE public.faqs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "faqs public read" ON public.faqs FOR SELECT TO anon, authenticated USING (is_published OR public.is_admin());
CREATE POLICY "faqs admin write" ON public.faqs FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE TABLE public.site_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.site_settings TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.site_settings TO authenticated;
GRANT ALL ON public.site_settings TO service_role;
ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "settings public read" ON public.site_settings FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "settings admin write" ON public.site_settings FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE TABLE public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid,
  action text NOT NULL,
  entity text,
  entity_id text,
  meta jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.audit_logs TO authenticated;
GRANT ALL ON public.audit_logs TO service_role;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "audit admin read" ON public.audit_logs FOR SELECT TO authenticated USING (public.is_admin());
CREATE POLICY "audit admin insert" ON public.audit_logs FOR INSERT TO authenticated WITH CHECK (public.is_admin() AND actor_id = auth.uid());

-- ===== Seed data =====
INSERT INTO public.categories (slug, name, subtitle, description, sort_order) VALUES
 ('remaps', 'فایل ریمپ شده', 'Remapped ECU Files', 'دانلود فایل‌های ریمپ شده و تست‌شدهٔ ایسیو', 1),
 ('damos', 'داموس / مپ‌پک', 'Damos – Map Pack', 'داموس و لیست مپ‌پک ایسیوهای رایج', 2),
 ('dump', 'دامپ خام', 'Original Dumps', 'دامپ خام و اورجینال ایسیو', 3);

INSERT INTO public.brands (slug, name, name_en, sort_order) VALUES
 ('bosch','بوش','Bosch',1),('siemens','زیمنس','Siemens',2),('easyu','ایزیو','EasyU',3),('ezu','ای‌زدیو','EZU',4),
 ('maw','غرب استیل','MAW',5),('sagem','ساژم','Sagem',6),('ssat','اس‌اس‌ای‌تی','SSAT',7),('valeo','والئو','Valeo',8),
 ('aecs','ای‌ای‌سی‌اس','AECS',9),('delphi','دلفی','Delphi',10);

INSERT INTO public.product_groups (slug, label, sort_order) VALUES
 ('peugeot','پژو',1),('peugeot-206','پژو 206',2),('peugeot-405','پژو 405',3),('peugeot-pars','پژو پارس',4),
 ('samand','سمند',5),('arisan','آریسان',6),('runa','رانا',7),('saipa','محصولات سایپا',8),('pride','پراید',9),
 ('tiba','تیبا',10),('quick','کوییک',11),('saina','ساینا',12),('zamiad','زامیاد',13),('mazda','مزدا',14),
 ('paykan-roa-ardi','پیکان، روآ، آردی',15),('j34','J34',16),('slc','SLC',17),('iko','IKO',18),('xuy','XuY',19),
 ('me-7-4-4','Bosch ME.7.4.4',20),('me-7-4-5','Bosch ME.7.4.5',21),('me-7-4-9','Bosch ME.7.4.9',22),('me-7-4-11','Bosch ME.7.4.11',23),
 ('me-7-9-7','Bosch ME.7.9.7',24),('me-17-9-7','Bosch ME.17.9.7',25),('m-7-4-4','Bosch M.7.4.4',26),('m-7-9-7','Bosch M.7.9.7',27),
 ('me-17','Bosch ME.17',28),('me-7-8','Bosch ME.7.8',29),('me-7-8-8','Bosch ME.7.8.8',30),('other','سایر',99);

INSERT INTO public.products (slug, title, category_id, brand_id, model, vehicle, group_slugs, price, status, is_featured, description)
SELECT v.slug, v.title, c.id, b.id, v.model, v.vehicle, v.groups, v.price, 'published', v.featured, 'فایل تست‌شده روی خودرو. پس از پرداخت، لینک دانلود در حساب کاربری فعال می‌شود.'
FROM (VALUES
 ('zamiad-bifuel-a31szbc2-ca6','فایل ریمپ ایسیو زیمنس خودرو زامیاد مدل Zamiad-Bifuel(A31SZBC2)(CA6)','remaps','siemens','Zamiad-Bifuel(A31SZBC2)(CA6)','زامیاد','{saipa,zamiad}'::text[],380000,true),
 ('bosch-me-7-4-9-pt-sms-amper','فایل ریمپ ایسیو بوش مدل ME-7-4-9-PT-SMS-Amper','remaps','bosch','ME-7-4-9-PT-SMS-Amper',NULL,'{me-7-4-9}',287000,true),
 ('valeo-206-j34p-johnson','فایل ریمپ ایسیو والئو خودرو پژو 206 مدل 206-J34P-Johnson','remaps','valeo','206-J34P-Johnson','پژو 206','{peugeot,peugeot-206,j34}',380000,true),
 ('pride-bifuel-can-fix-ca6','فایل ریمپ ایسیو زیمنس خودرو پراید مدل Pride_Bifuel_CAN_FIX(CA6)','remaps','siemens','Pride_Bifuel_CAN_FIX(CA6)','پراید','{saipa,pride}',380000,false),
 ('sagem-s2000-25','فایل ریمپ ایسیو ساژم S2000 مدل Sagem_S2000_25','remaps','sagem','Sagem_S2000_25',NULL,'{other}',338000,false),
 ('runna-cbme4-fix','فایل ریمپ ایسیو زیمنس خودرو رانا مدل Runna_CBME4(Fix)','remaps','siemens','Runna_CBME4(Fix)','رانا','{runa}',380000,true),
 ('zamiad-bifuel-ica31s10-ca6','فایل ریمپ ایسیو زیمنس خودرو زامیاد مدل Zamiad-Bifuel(ICA31S10)(CA6)','remaps','siemens','Zamiad-Bifuel(ICA31S10)(CA6)','زامیاد','{saipa,zamiad}',380000,false),
 ('pride-vanet-petrol-cge-noflash','فایل ریمپ ایسیو زیمنس خودرو پراید مدل Pride_Vanet-Petrol(CGE)Noflash','remaps','siemens','Pride_Vanet-Petrol(CGE)Noflash','پراید','{saipa,pride}',380000,false),
 ('pride-petrol-cge-noflash-fix1','فایل ریمپ ایسیو زیمنس خودرو پراید مدل Pride-Petrol(CGE)Noflash(Fix1)','remaps','siemens','Pride-Petrol(CGE)Noflash(Fix1)','پراید','{saipa,pride}',380000,false),
 ('ssat-iko-pt-noflsh-x4gi2s07','فایل ریمپ ایسیو SSAT مدل SSAT-IKO(PT-NoFlsh)(X4GI2S07)','remaps','ssat','SSAT-IKO(PT-NoFlsh)(X4GI2S07)',NULL,'{iko}',380000,false),
 ('pride-petrol-bifuelecu','فایل ریمپ ایسیو زیمنس خودرو پراید مدل Pride-Petrol(BifuelECU)','remaps','siemens','Pride-Petrol(BifuelECU)','پراید','{saipa,pride}',380000,false),
 ('zamiad-petrol-ca2szic2','فایل ریمپ ایسیو زیمنس خودرو زامیاد مدل Zamiad-Petrol(CA2SZIC2)','remaps','siemens','Zamiad-Petrol(CA2SZIC2)','زامیاد','{saipa,zamiad}',380000,false),
 ('ezu-saipa-convert','فایل ریمپ ایسیو ایزدیو EZU مدل EZU_SAIPA(Convert)','remaps','ezu','EZU_SAIPA(Convert)','سایپا','{saipa}',338000,false),
 ('ssat-pars-petrol-euro4-fix','فایل ریمپ ایسیو SSAT خودرو پژو پارس مدل SSAT-Pars-Petrol(EURO4)Fix','remaps','ssat','SSAT-Pars-Petrol(EURO4)Fix','پژو پارس','{peugeot,peugeot-pars}',380000,false),
 ('rd-noimmo-petrol','فایل ریمپ ایسیو زیمنس خودرو آردی مدل RD(NoImmo)-Petrol','remaps','siemens','RD(NoImmo)-Petrol','آردی','{paykan-roa-ardi}',380000,false),
 ('siemens-continental-eeprom','فایل ریمپ ایسیو زیمنس بکاپ مدل Siemens_Continental(EEPROM)','remaps','siemens','Siemens_Continental(EEPROM)',NULL,'{other}',380000,false),
 ('valeo-j34p-9664589880','فایل ریمپ ایسیو والئو J34 مدل J34P(9664589880)','remaps','valeo','J34P(9664589880)',NULL,'{j34}',380000,false),
 ('pride-petrol-cr3','فایل ریمپ ایسیو زیمنس خودرو پراید مدل Pride-Petrol(CR3)','remaps','siemens','Pride-Petrol(CR3)','پراید','{saipa,pride}',380000,false),
 ('sagem-s2000-206-3e-966x880','فایل ریمپ ایسیو ساژم S2000 مدل Sagem_S2000_206_3E_966x880 خودرو پژو 206','remaps','sagem','Sagem_S2000_206_3E_966x880','پژو 206','{peugeot,peugeot-206}',338000,false),
 ('valeo-j34p-9666262880','فایل ریمپ ایسیو والئو J34 مدل J34P(9666262880)','remaps','valeo','J34P(9666262880)',NULL,'{j34}',380000,false),
 ('pride-bifuel-cb7-sc800pm1','فایل ریمپ ایسیو زیمنس خودرو پراید مدل Pride_Bifuel(CB7)(SC800PM1)','remaps','siemens','Pride_Bifuel(CB7)(SC800PM1)','پراید','{saipa,pride}',380000,false),
 ('ezu-runa-mt6-ik014x80ad-i150','فایل ریمپ ایسیو ایزدیو EZU مدل EZU_RUNA_MT6_IK014x80AD-I150 خودرو رانا','remaps','ezu','EZU_RUNA_MT6_IK014x80AD-I150','رانا','{runa}',338000,false),
 ('samand-ef7-cge-yg20240135-fix','فایل ریمپ ایسیو زیمنس خودرو سمند مدل Samand_EF7(CGE)(YG20240135)Fix','remaps','siemens','Samand_EF7(CGE)(YG20240135)Fix','سمند','{samand}',380000,false),
 ('bosch-me-7-4-4-964x9480','فایل ریمپ ایسیو بوش مدل ME-7-4-4-964x9480','remaps','bosch','ME-7-4-4-964x9480',NULL,'{me-7-4-4}',295000,false),
 ('samandef7-petrol-fix1','فایل ریمپ ایسیو زیمنس خودرو سمند مدل SamandEF7-Petrol(Fix1)','remaps','siemens','SamandEF7-Petrol(Fix1)','سمند','{samand}',380000,false),
 ('valeo-lc','فایل ریمپ ایسیو والئو مدل LC','remaps','valeo','LC',NULL,'{other}',380000,false),
 ('pride-petrol-lznf-noflash','فایل ریمپ ایسیو زیمنس خودرو پراید مدل Pride-Petrol-(LZNF)Noflash','remaps','siemens','Pride-Petrol-(LZNF)Noflash','پراید','{saipa,pride}',410000,false),
 ('bosch-me-7-4-4-965x6680','فایل ریمپ ایسیو بوش مدل ME-7-4-4-965x6680','remaps','bosch','ME-7-4-4-965x6680',NULL,'{me-7-4-4}',295000,false),
 ('bosch-me-7-4-4-965x6380','فایل ریمپ ایسیو بوش مدل ME-7-4-4-965x6380','remaps','bosch','ME-7-4-4-965x6380',NULL,'{me-7-4-4}',295000,false),
 ('maw-206-tu3-em1002-k4d7f3','فایل ریمپ ایسیو غرب استیل مدل MAW-206-TU3-EM1002-K4D7F3 پژو 206 TU3','remaps','maw','MAW-206-TU3-EM1002-K4D7F3','پژو 206 TU3','{peugeot,peugeot-206}',318000,false),
 ('damos-bosch-me-7-4-4','داموس / مپ‌پک ایسیو بوش ME.7.4.4','damos','bosch','ME.7.4.4',NULL,'{me-7-4-4}',450000,true),
 ('damos-bosch-me-7-4-9','داموس / مپ‌پک ایسیو بوش ME.7.4.9','damos','bosch','ME.7.4.9',NULL,'{me-7-4-9}',450000,false),
 ('damos-siemens-pride-cge','داموس / مپ‌پک ایسیو زیمنس پراید CGE','damos','siemens','Pride CGE','پراید','{saipa,pride}',420000,false),
 ('damos-valeo-j34','داموس / مپ‌پک ایسیو والئو J34','damos','valeo','J34','پژو 206','{j34,peugeot-206}',420000,false),
 ('dump-bosch-me-7-4-4-original','دامپ خام ایسیو بوش ME.7.4.4 اورجینال','dump','bosch','ME.7.4.4',NULL,'{me-7-4-4}',180000,true),
 ('dump-siemens-pride-cge-original','دامپ خام ایسیو زیمنس پراید CGE اورجینال','dump','siemens','Pride CGE','پراید','{saipa,pride}',150000,false),
 ('dump-delphi-dcm-original','دامپ خام ایسیو دلفی DCM اورجینال','dump','delphi','DCM',NULL,'{other}',160000,false)
) AS v(slug,title,cat,brand,model,vehicle,groups,price,featured)
JOIN public.categories c ON c.slug = v.cat
JOIN public.brands b ON b.slug = v.brand;

INSERT INTO public.faqs (question, answer, sort_order) VALUES
 ('چگونه می‌توانم خرید کنم؟','پس از انتخاب محصول به سبد خرید بروید و پرداخت آنلاین را انجام دهید. بلافاصله بعد از پرداخت، لینک دانلود در حساب کاربری شما فعال می‌شود.',1),
 ('نحوه پرداخت چگونه است؟','در حال حاضر فقط پرداخت آنلاین از طریق درگاه زرین‌پال با کلیه کارت‌های عضو شتاب امکان‌پذیر است.',2),
 ('زمان تحویل چقدر است؟','محصولات دانلودی هستند؛ پس از پرداخت موفق، لینک دانلود به‌صورت محدود (تعداد و زمان) فعال می‌شود.',3),
 ('آیا برای سفارش نیاز به حساب کاربری دارم؟','بله. لینک‌های دانلود در حساب کاربری شما نگهداری می‌شوند و تا قبل از انقضا از همان‌جا قابل دسترسی هستند.',4),
 ('فایل دانلودشده به درستی استخراج نمی‌شود!','ابتدا نرم‌افزار فشرده‌ساز خود را بررسی کنید. اگر مطمئن شدید فایل آسیب دیده، از بخش ارتباط با ما پیام دهید تا فایل مجدداً برای شما ارسال شود.',5),
 ('پس از پرداخت لینک دانلود نمایش داده نشد، چه کنم؟','شماره سفارش و کد پیگیری پرداخت را از بخش ارتباط با ما ارسال کنید تا در اسرع وقت بررسی شود.',6),
 ('آیا امکان دانلود ایسیو به‌صورت حضوری وجود دارد؟','در حال حاضر خدمات حضوری ارائه نمی‌شود؛ تیم بانک ریمپ در حال گسترش خدمات تخصصی است.',7);

INSERT INTO public.site_settings (key, value) VALUES
 ('store', '{"name":"بانک ریمپ","tagline":"مرجع فایل‌های تخصصی ایسیو","phone":"09197573780","email":"info@remapbank.ir","telegram":"https://t.me/remapbank_ir","instagram":"","address":""}'),
 ('payment', '{"zarinpal_sandbox": true, "currency": "IRT"}'),
 ('about', '{"title":"درباره بانک ریمپ","history":["بانک ریمپ متشکل از افراد متخصص در زمینه تعمیرات خودرو به‌ویژه تعمیرات و ریمپ ایسیو است که بخشی از فعالیت خود را در این وب‌سایت با همکاران خویش در سطح کشور به اشتراک گذاشته است.","با توجه به گستردگی انواع ایسیو، ما در اینجا آنچه که پیش‌نیاز ریمپ تخصصی خودرو است را فراهم نموده‌ایم تا با خیالی آسوده به کسب‌وکار خویش بپردازید."],"customers":["افراد متخصص حوزه تعمیرات ایسیو","افراد متخصص حوزه ریمپ و تیونینگ خودرو","همه دوستداران و علاقه‌مندان به ریمپ خودرو"]}');