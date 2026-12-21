import { useQuery } from "@tanstack/react-query";
import { getCatalogMeta, getSiteSettings } from "@/lib/catalog.functions";
import { cmsGetNavigation } from "@/lib/cms.functions";

export function useCatalogMeta() {
  return useQuery({
    queryKey: ["catalog-meta"],
    queryFn: () => getCatalogMeta(),
    staleTime: 5 * 60_000,
  });
}

export function useSiteSettings() {
  return useQuery({
    queryKey: ["site-settings"],
    queryFn: () => getSiteSettings(),
    staleTime: 10 * 60_000,
  });
}

/** CMS menus assigned to header/footer. Null location = use the built-in static nav. */
export function useCmsNavigation() {
  return useQuery({
    queryKey: ["cms-navigation"],
    queryFn: () => cmsGetNavigation(),
    staleTime: 2 * 60_000,
  });
}
