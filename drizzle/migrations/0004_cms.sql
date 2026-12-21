-- ============================================================================
-- Remap Bank — built-in CMS (Phase 2)
-- New tables only. No existing table is altered.
-- Apply once:  psql "$DATABASE_URL" -f drizzle/migrations/0004_cms.sql
-- ============================================================================

-- ===== Media library (files live in the existing storage dir under media/) =====
CREATE TABLE IF NOT EXISTS public.cms_media (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  filename text NOT NULL,
  title text,
  alt text NOT NULL DEFAULT '',
  caption text,
  mime text NOT NULL,
  size bigint NOT NULL DEFAULT 0,
  width int,
  height int,
  format text NOT NULL DEFAULT '',
  path text NOT NULL,
  variants jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_cms_media_created ON public.cms_media (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_cms_media_format ON public.cms_media (format);
CREATE TRIGGER cms_media_updated_at BEFORE UPDATE ON public.cms_media
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ===== Blog taxonomy =====
CREATE TABLE IF NOT EXISTS public.cms_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL,
  description text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_cms_categories_slug ON public.cms_categories (slug);

CREATE TABLE IF NOT EXISTS public.cms_tags (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_cms_tags_slug ON public.cms_tags (slug);

-- ===== Pages =====
-- status: draft | published | scheduled. Public reads come only from cms_live.
CREATE TABLE IF NOT EXISTS public.cms_pages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL DEFAULT '',
  slug text NOT NULL DEFAULT '',
  excerpt text,
  template text NOT NULL DEFAULT 'default'
    CHECK (template IN ('default', 'wide', 'landing')),
  blocks jsonb NOT NULL DEFAULT '[]'::jsonb,
  seo_title text,
  seo_description text,
  canonical_url text,
  og_image_id uuid REFERENCES public.cms_media(id) ON DELETE SET NULL,
  noindex boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'published', 'scheduled')),
  scheduled_at timestamptz,
  published_at timestamptz,
  last_publish_error text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_cms_pages_slug ON public.cms_pages (slug);
CREATE INDEX IF NOT EXISTS idx_cms_pages_status ON public.cms_pages (status);
CREATE TRIGGER cms_pages_updated_at BEFORE UPDATE ON public.cms_pages
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ===== Posts =====
CREATE TABLE IF NOT EXISTS public.cms_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL DEFAULT '',
  slug text NOT NULL DEFAULT '',
  excerpt text,
  blocks jsonb NOT NULL DEFAULT '[]'::jsonb,
  category_id uuid REFERENCES public.cms_categories(id) ON DELETE SET NULL,
  featured_media_id uuid REFERENCES public.cms_media(id) ON DELETE SET NULL,
  author_id uuid,
  author_name text,
  seo_title text,
  seo_description text,
  canonical_url text,
  og_image_id uuid REFERENCES public.cms_media(id) ON DELETE SET NULL,
  noindex boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'published', 'scheduled')),
  scheduled_at timestamptz,
  published_at timestamptz,
  last_publish_error text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_cms_posts_slug ON public.cms_posts (slug);
CREATE INDEX IF NOT EXISTS idx_cms_posts_status ON public.cms_posts (status);
CREATE INDEX IF NOT EXISTS idx_cms_posts_category ON public.cms_posts (category_id);
CREATE TRIGGER cms_posts_updated_at BEFORE UPDATE ON public.cms_posts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.cms_post_tags (
  post_id uuid NOT NULL REFERENCES public.cms_posts(id) ON DELETE CASCADE,
  tag_id uuid NOT NULL REFERENCES public.cms_tags(id) ON DELETE CASCADE,
  PRIMARY KEY (post_id, tag_id)
);

-- ===== Revisions (lightweight snapshots of the working copy) =====
CREATE TABLE IF NOT EXISTS public.cms_revisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type text NOT NULL CHECK (entity_type IN ('page', 'post')),
  entity_id uuid NOT NULL,
  snapshot jsonb NOT NULL,
  note text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_cms_revisions_entity
  ON public.cms_revisions (entity_type, entity_id, created_at DESC);

-- ===== Live / published snapshot. Public content is read from here only. =====
CREATE TABLE IF NOT EXISTS public.cms_live (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type text NOT NULL CHECK (entity_type IN ('page', 'post')),
  entity_id uuid NOT NULL,
  slug text NOT NULL,
  title text NOT NULL,
  payload jsonb NOT NULL,
  published_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (entity_type, entity_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS cms_live_slug_key ON public.cms_live (lower(slug));
CREATE INDEX IF NOT EXISTS idx_cms_live_type ON public.cms_live (entity_type, published_at DESC);

-- ===== Menus =====
CREATE TABLE IF NOT EXISTS public.cms_menus (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  location text CHECK (location IS NULL OR location IN ('header', 'footer')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS cms_menus_location_key
  ON public.cms_menus (location) WHERE location IS NOT NULL;
CREATE TRIGGER cms_menus_updated_at BEFORE UPDATE ON public.cms_menus
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.cms_menu_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  menu_id uuid NOT NULL REFERENCES public.cms_menus(id) ON DELETE CASCADE,
  label text NOT NULL,
  url text NOT NULL,
  sort_order int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_cms_menu_items_menu ON public.cms_menu_items (menu_id, sort_order);

-- ===== CMS settings / SEO controls (key/value) =====
-- Keys: robots, organization, defaults, blog, sitemap_cache, cache_version
CREATE TABLE IF NOT EXISTS public.cms_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.cms_settings (key, value) VALUES
  ('robots', '{"index": true, "disallow": []}'::jsonb),
  ('organization', '{"name": "بانک ریمپ", "logoUrl": "", "sameAs": []}'::jsonb),
  ('defaults', '{"titleSuffix": "بانک ریمپ", "ogImageId": null}'::jsonb),
  ('blog', '{"title": "مجله بانک ریمپ", "description": "مقالات فنی درباره ریمپ، داموس و ایسیو خودرو.", "perPage": 9, "defaultAuthor": "تیم بانک ریمپ"}'::jsonb)
ON CONFLICT (key) DO NOTHING;
