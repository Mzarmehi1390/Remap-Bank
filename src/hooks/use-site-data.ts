import { useQuery } from "@tanstack/react-query";
import { getCatalogMeta, getSiteSettings } from "@/lib/catalog.functions";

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
