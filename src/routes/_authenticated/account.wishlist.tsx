import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Skeleton } from "@/components/ui/skeleton";
import { ProductCard } from "@/components/site/ProductCard";
import { useCart } from "@/lib/cart-context";
import { getProductsByIds } from "@/lib/catalog.functions";

export const Route = createFileRoute("/_authenticated/account/wishlist")({
  component: WishlistPage,
});

function WishlistPage() {
  const { wishlist, ready } = useCart();
  const ids = [...wishlist];
  const { data, isLoading, error } = useQuery({
    queryKey: ["wishlist", [...ids].sort().join(",")],
    queryFn: () => getProductsByIds({ data: { ids } }),
    enabled: ready && ids.length > 0,
  });
  if (!ready)
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <Skeleton key={i} className="h-72 rounded-xl" />
        ))}
      </div>
    );
  if (!ids.length)
    return <p className="py-12 text-center text-muted-foreground">لیست علاقه‌مندی شما خالی است.</p>;
  if (isLoading)
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {ids.map((i) => (
          <Skeleton key={i} className="h-72 rounded-xl" />
        ))}
      </div>
    );
  if (error)
    return (
      <p className="py-12 text-center text-destructive">بارگذاری لیست علاقه‌مندی ناموفق بود.</p>
    );
  if (!data?.length)
    return (
      <p className="py-12 text-center text-muted-foreground">
        محصولات این لیست دیگر در دسترس نیستند.
      </p>
    );
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {data.map((p) => (
        <ProductCard key={p.id} product={p} />
      ))}
    </div>
  );
}
