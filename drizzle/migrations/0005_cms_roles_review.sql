ALTER TABLE public.cms_pages DROP CONSTRAINT IF EXISTS cms_pages_status_check;
ALTER TABLE public.cms_pages ADD CONSTRAINT cms_pages_status_check
  CHECK (status IN ('draft', 'pending_review', 'published', 'scheduled'));
ALTER TABLE public.cms_posts DROP CONSTRAINT IF EXISTS cms_posts_status_check;
ALTER TABLE public.cms_posts ADD CONSTRAINT cms_posts_status_check
  CHECK (status IN ('draft', 'pending_review', 'published', 'scheduled'));
