import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, Minus, Plus, ShoppingCart, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useCart } from "@/lib/cart-context";
import { useAuth } from "@/lib/auth-context";
import { getCartHint } from "@/lib/cart.functions";
import { formatToman, toFa } from "@/lib/format";

export const Route = createFileRoute("/cart")({
  head: () => ({
    meta: [
      { title: "سبد خرید | بانک ریمپ" },
      {
        name: "description",
        content: "سبد خرید فایل‌های ریمپ، داموس و دامپ ایسیو شما در بانک ریمپ.",
      },
      { property: "og:title", content: "سبد خرید | بانک ریمپ" },
      { property: "og:description", content: "بررسی و نهایی‌سازی سفارش فایل‌های ایسیو." },
    ],
  }),
  // The server cannot read the cart; this reads the `br_cart` cookie hint (see
  // CartProvider) so an empty cart can be rendered in the SSR HTML.
  loader: () => getCartHint(),
  component: CartPage,
});

function EmptyCart() {
  return (
    <div className="flex justify-center py-8">
      <div className="card-tech w-full max-w-lg p-10 text-center">
        <span className="eyebrow">Order sheet / 00</span>
        <ShoppingCart className="mx-auto mt-4 size-10 text-primary" strokeWidth={1.4} />
        <h2 className="mt-4 font-display text-2xl font-bold">سبد خرید شما خالی است</h2>
        <p className="mt-2 text-sm leading-7 text-muted-foreground">
          از فروشگاه، فایل موردنظر ایسیو خود را انتخاب کنید.
        </p>
        <Button asChild className="mt-6 rounded-none">
          <Link to="/shop" search={{}}>
            رفتن به فروشگاه <ArrowLeft />
          </Link>
        </Button>
      </div>
    </div>
  );
}

function CartPage() {
  const { lines, products, ready, loadingProducts, subtotal, setQuantity, remove, clear, count } =
    useCart();
  const { user } = useAuth();
  // 0 when the server knows the cart is empty, 1 when it may have lines.
  const hint = Route.useLoaderData();

  return (
    <div className="container-x py-8">
      {/* The header, and the empty-cart card for an empty cart, are in the
          server HTML (the rest of the body waits for the storage/account
          read), so the page paints content and its LCP on the first frame. */}
      <div className="mb-6 flex items-end justify-between border-b-2 border-ink pb-4">
        <div>
          <div className="eyebrow flex items-center gap-3">
            <span className="h-px w-8 bg-primary" /> ORDER SHEET
          </div>
          <h1 className="mt-2 font-display text-3xl font-bold">
            سبد خرید <span className="num text-primary">({toFa(ready ? count : 0)})</span>
          </h1>
        </div>
        <Link
          to="/shop"
          search={{}}
          className="hidden font-mono text-[11px] text-muted-foreground hover:text-primary sm:block"
        >
          + ADD MORE FILES
        </Link>
      </div>

      {!ready ? (
        hint === 1 ? (
          <div className="space-y-3">
            <Skeleton className="h-28 w-full rounded-none" />
          </div>
        ) : (
          <EmptyCart />
        )
      ) : lines.length === 0 ? (
        <EmptyCart />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-3">
          {loadingProducts && products.length === 0
            ? Array.from({ length: lines.length }).map((_, i) => (
                <Skeleton key={i} className="h-24 w-full rounded-none" />
              ))
            : lines.map((l, idx) => {
                const p = products.find((x) => x.id === l.productId);
                if (!p) return null;
                return (
                  <div
                    key={l.productId}
                    className="card-tech flex flex-wrap items-center gap-4 p-4"
                  >
                    <span className="font-mono text-xs text-muted-foreground">
                      {String(idx + 1).padStart(2, "0")}
                    </span>
                    <div className="size-16 shrink-0 overflow-hidden border border-border bg-surface">
                      {p.image_url ? (
                        <img
                          src={p.image_url}
                          alt={p.title}
                          className="size-full object-cover"
                          loading="lazy"
                        />
                      ) : null}
                    </div>
                    <div className="min-w-40 flex-1">
                      <Link
                        to="/product/$slug"
                        params={{ slug: p.slug }}
                        className="font-bold hover:text-primary"
                      >
                        {p.title}
                      </Link>
                      <p className="mt-1 font-mono text-[11px] text-muted-foreground" dir="ltr">
                        {p.brand?.name} {p.model ? ` / ${p.model}` : ""}
                      </p>
                    </div>
                    <div className="flex items-center border border-ink/30">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-8 rounded-none"
                        aria-label="کاهش"
                        onClick={() => void setQuantity(l.productId, l.quantity - 1)}
                      >
                        <Minus className="size-4" />
                      </Button>
                      <span className="w-8 text-center font-mono text-sm num">
                        {toFa(l.quantity)}
                      </span>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-8 rounded-none"
                        aria-label="افزایش"
                        disabled={p.stock != null && l.quantity >= p.stock}
                        onClick={() => void setQuantity(l.productId, l.quantity + 1)}
                      >
                        <Plus className="size-4" />
                      </Button>
                    </div>
                    <div className="w-32 text-left font-semibold num">
                      {formatToman(p.price * l.quantity)}
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="حذف"
                      className="rounded-none text-destructive hover:bg-destructive/10 hover:text-destructive"
                      onClick={() => void remove(l.productId)}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                );
              })}
          <Button
            variant="outline"
            size="sm"
            className="rounded-none border-ink/40"
            onClick={() => void clear()}
          >
            خالی کردن سبد
          </Button>
        </div>

        <aside className="ink-panel h-fit p-5 lg:sticky lg:top-28">
          <div className="font-mono text-[10px] tracking-widest text-paper/50">
            SUMMARY / جمع سفارش
          </div>
          <div className="mt-4 space-y-3 border-b border-paper/15 pb-4">
            <div className="flex items-baseline justify-between">
              <span className="text-sm text-paper/65">جمع کل</span>
              <span className="font-display text-2xl font-bold num">{formatToman(subtotal)}</span>
            </div>
          </div>
          <p className="mt-4 text-xs leading-6 text-paper/55">
            کد تخفیف را در مرحله تسویه‌حساب وارد کنید. همه محصولات دیجیتال و بدون هزینه ارسال هستند.
          </p>
          <Button asChild className="mt-5 w-full rounded-none" size="lg">
            <Link to="/checkout">{user ? "ادامه و تسویه‌حساب" : "ورود و تسویه‌حساب"}</Link>
          </Button>
        </aside>
        </div>
      )}
    </div>
  );
}
