import { Link } from "@tanstack/react-router";
import { Check, Cpu, Heart, ShoppingCart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useCart } from "@/lib/cart-context";
import { formatToman } from "@/lib/format";
import type { PublicProduct } from "@/lib/catalog.functions";
import { cn } from "@/lib/utils";

export function ProductCard({
  product,
  className,
}: {
  product: PublicProduct;
  className?: string;
}) {
  const { add, has, wishlist, toggleWishlist } = useCart();
  const inCart = has(product.id);
  const wished = wishlist.has(product.id);
  const outOfStock = product.stock != null && product.stock <= 0;
  const discount =
    product.compare_at_price && product.compare_at_price > product.price
      ? Math.round(100 - (product.price / product.compare_at_price) * 100)
      : 0;

  return (
    <article
      className={cn(
        "card-tech group relative flex flex-col overflow-hidden transition hover:-translate-y-0.5 hover:shadow-glow",
        className,
      )}
    >
      <Link
        to="/product/$slug"
        params={{ slug: product.slug }}
        className="relative block aspect-[4/3] overflow-hidden bg-surface-2"
      >
        {product.image_url ? (
          <img
            src={product.image_url}
            alt={product.title}
            loading="lazy"
            className="size-full object-cover transition duration-500 group-hover:scale-105"
          />
        ) : (
          <div className="grid size-full place-items-center grid-bg">
            <Cpu className="size-14 text-primary/60" strokeWidth={1.2} />
          </div>
        )}
        <div className="absolute top-3 right-3 flex gap-1.5">
          {product.category && (
            <Badge variant="secondary" className="backdrop-blur">
              {product.category.name}
            </Badge>
          )}
          {discount > 0 && (
            <Badge className="bg-destructive text-destructive-foreground">٪{discount}</Badge>
          )}
        </div>
      </Link>
      <button
        type="button"
        onClick={() => toggleWishlist(product.id)}
        aria-label={wished ? "حذف از علاقه‌مندی‌ها" : "افزودن به علاقه‌مندی‌ها"}
        className={cn(
          "absolute top-3 left-3 grid size-9 place-items-center rounded-full bg-background/70 backdrop-blur transition hover:bg-background",
          wished && "text-destructive",
        )}
      >
        <Heart className={cn("size-4", wished && "fill-current")} />
      </button>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          {product.brand && (
            <span className="font-mono uppercase tracking-wide">
              {product.brand.name_en ?? product.brand.name}
            </span>
          )}
          {product.vehicle && (
            <>
              <span>•</span>
              <span>{product.vehicle}</span>
            </>
          )}
        </div>
        <Link
          to="/product/$slug"
          params={{ slug: product.slug }}
          className="line-clamp-2 min-h-[2.75rem] text-sm font-semibold leading-6 hover:text-primary"
        >
          {product.title}
        </Link>
        {product.model && (
          <p className="truncate font-mono text-xs text-muted-foreground" dir="ltr">
            {product.model}
          </p>
        )}
        <div className="mt-auto flex items-end justify-between gap-2 pt-2">
          <div>
            {discount > 0 && (
              <div className="text-xs text-muted-foreground line-through num">
                {formatToman(product.compare_at_price)}
              </div>
            )}
            <div className="font-bold text-primary num">{formatToman(product.price)}</div>
          </div>
          <Button
            size="sm"
            variant={inCart ? "secondary" : "default"}
            disabled={outOfStock}
            onClick={() => (inCart ? undefined : add(product.id))}
            asChild={inCart}
          >
            {inCart ? (
              <Link to="/cart">
                <Check /> در سبد
              </Link>
            ) : outOfStock ? (
              <span>ناموجود</span>
            ) : (
              <span className="inline-flex items-center gap-1.5">
                <ShoppingCart /> افزودن
              </span>
            )}
          </Button>
        </div>
      </div>
    </article>
  );
}

export function ProductCardSkeleton() {
  return (
    <div className="card-tech overflow-hidden">
      <div className="aspect-[4/3] animate-pulse bg-surface-2" />
      <div className="space-y-3 p-4">
        <div className="h-3 w-1/3 animate-pulse rounded bg-muted" />
        <div className="h-4 w-full animate-pulse rounded bg-muted" />
        <div className="h-4 w-2/3 animate-pulse rounded bg-muted" />
        <div className="flex justify-between pt-2">
          <div className="h-5 w-24 animate-pulse rounded bg-muted" />
          <div className="h-8 w-20 animate-pulse rounded bg-muted" />
        </div>
      </div>
    </div>
  );
}
