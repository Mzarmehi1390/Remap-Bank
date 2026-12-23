import { Link } from "@tanstack/react-router";
import { Check, Heart, ShoppingCart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCart } from "@/lib/cart-context";
import { formatToman, toFa } from "@/lib/format";
import type { PublicProduct } from "@/lib/catalog.functions";
import { cn } from "@/lib/utils";
import { EcuSchematic } from "@/components/site/EcuSchematic";

export function ProductCard({
  product,
  className,
  index,
  priority = false,
}: {
  product: PublicProduct;
  className?: string;
  index?: number;
  priority?: boolean;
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
        "card-tech group relative flex flex-col transition-shadow duration-200 hover:shadow-[6px_6px_0_0_var(--ink)]",
        className,
      )}
    >
      <Link
        to="/product/$slug"
        params={{ slug: product.slug }}
        className="relative block aspect-[16/10] overflow-hidden border-b border-border bg-surface"
      >
        {product.image_url ? (
          <img
            src={product.image_url}
            alt={product.title}
            loading={priority ? "eager" : "lazy"}
            decoding="async"
            className="size-full object-cover transition duration-500 group-hover:scale-[1.04]"
          />
        ) : (
          <div className="grid-bg size-full p-4 text-ink/80">
            <EcuSchematic />
          </div>
        )}
        <span className="absolute top-0 right-0 bg-ink px-2 py-1 font-mono text-[10px] tracking-widest text-paper">
          {product.category ? product.category.name : "ECU FILE"}
          {index != null && ` / ${String(index + 1).padStart(2, "0")}`}
        </span>
        {discount > 0 && (
          <span className="absolute bottom-0 left-0 bg-primary px-2 py-1 font-mono text-[11px] font-semibold text-primary-foreground num">
            -{toFa(discount)}%
          </span>
        )}
      </Link>
      <button
        type="button"
        onClick={() => toggleWishlist(product.id)}
        aria-label={wished ? "حذف از علاقه‌مندی‌ها" : "افزودن به علاقه‌مندی‌ها"}
        className={cn(
          "absolute top-9 left-2 grid size-8 place-items-center border border-border bg-card/95 transition hover:border-ink",
          wished && "border-primary text-primary",
        )}
      >
        <Heart className={cn("size-4", wished && "fill-current")} />
      </button>
      <div className="flex flex-1 flex-col p-4">
        <div className="eyebrow flex items-center gap-2">
          {product.brand && (
            <span className="text-ink">{product.brand.name_en ?? product.brand.name}</span>
          )}
          {product.brand && product.vehicle && <span className="text-primary">/</span>}
          {product.vehicle && <span className="truncate">{product.vehicle}</span>}
        </div>
        <Link
          to="/product/$slug"
          params={{ slug: product.slug }}
          className="mt-2 line-clamp-2 min-h-[2.75rem] text-sm font-bold leading-6 transition-colors group-hover:text-primary"
        >
          {product.title}
        </Link>
        <div className="mt-2 flex items-center gap-2 border-y border-dashed border-border py-2 font-mono text-[11px] text-muted-foreground">
          <span className="text-muted-foreground">MODEL</span>
          <span dir="ltr" className="truncate text-foreground">
            {product.model || "—"}
          </span>
        </div>
        <div className="mt-auto flex items-end justify-between gap-2 pt-3">
          <div>
            {discount > 0 && (
              <div className="font-mono text-[11px] text-muted-foreground line-through num">
                {formatToman(product.compare_at_price)}
              </div>
            )}
            <div className="font-display text-base font-bold text-ink num">
              {formatToman(product.price)}
            </div>
          </div>
          <Button
            size="sm"
            variant={inCart ? "secondary" : "default"}
            disabled={outOfStock}
            onClick={() => (inCart ? undefined : add(product.id))}
            asChild={inCart}
            className="rounded-none"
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
      <div className="aspect-[16/10] animate-pulse border-b border-border bg-surface-2" />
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
