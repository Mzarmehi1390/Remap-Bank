-- Harden public read access to products (Supabase backend).
-- Public and signed-in users must never read internal storage paths (file_path).
REVOKE SELECT ON public.products FROM anon, authenticated;

GRANT SELECT (
  id, slug, title, description, category_id, brand_id, model, vehicle, group_slugs,
  price, compare_at_price, stock, sold_count, status, is_featured, image_path,
  file_name, file_size, download_limit, download_days, created_at, updated_at
) ON public.products TO anon, authenticated;

-- products_public is a security_invoker view over the safe columns only.
GRANT SELECT ON public.products_public TO anon, authenticated;

-- Admin-only lookup of stored file paths (used by the admin panel).
CREATE OR REPLACE FUNCTION public.admin_product_file_paths()
RETURNS TABLE (id uuid, file_path text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.id, p.file_path FROM public.products p WHERE public.is_admin()
$$;

REVOKE ALL ON FUNCTION public.admin_product_file_paths() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_product_file_paths() TO authenticated;
