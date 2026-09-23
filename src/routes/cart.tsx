import { createFileRoute, Link } from "@tanstack/react-router";
import { Minus, Plus, ShoppingCart, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useCart } from "@/lib/cart-context";
import { formatToman, toFa } from "@/lib/format";

export const Route = createFileRoute("/cart")({
  head: () => ({
    meta: [
      { title: "سبد خرید | بانک ریمپ" },
      { name: "description", content: "سبد خرید فایل‌های ریمپ، داموس و دامپ ایسیو شما در بانک ریمپ." },
      { property: "og:title", content: "سبد خرید | بانک ریمپ" },
      { property: "og:description", content: "بررسی و نهایی‌سازی سبد خرید فایل‌های دیجیتال ایسیو." },
    ],
  }),
  component: CartPage,
});

function CartPage() {
  const { lines, products, loadingProducts, subtotal, remove, setQuantity, clear } = useCart();

  if (lines.length === 0) {
    return (
      <div className="container-x py-20 text-center">
        <ShoppingCart className="mx-auto size-12 text-muted-foreground" />
        <h1 className="mt-4 text-xl font-bold">سبد خرید شما خالی است</h1>
        <p className="mt-2 text-sm text-muted-foreground">از فروشگاه، فایل مورد نظر خود را انتخاب کنید.</p>
        <Button asChild className="mt-6">
          <Link to="/shop" search={{}}>
            رفتن به فروشگاه
          </Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="container-x py-10">
      <h1 className="text-2xl font-bold">سبد خرید</h1>
      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-3">
          {loadingProducts && products.length === 0
            ? lines.map((l) => <Skeleton key={l.productId} className="h-24 w-full rounded-xl" />)
            : lines.map((l) => {
                const p = products.find((x) => x.id === l.productId);
                if (!p) return null;
                const outOfStock = p.stock != null && p.stock < l.quantity;
                return (
                  <Card key={l.productId} className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
                    <div className="size-16 shrink-0 overflow-hidden rounded-lg bg-muted">
                      {p.image_url ? <img src={p.image_url} alt={p.title} className="size-full object-cover" /> : null}
                    </div>
                    <div className="min-w-0 flex-1">
                      <Link to="/product/$slug" params={{ slug: p.slug }} className="font-semibold hover:text-primary">
                        {p.title}
                      </Link>
                      <p className="mt-1 text-xs text-muted-foreground">{p.brand?.name ?? ""}</p>
                      {outOfStock && <p className="mt-1 text-xs text-destructive">موجودی کافی نیست</p>}
                    </div>
                    <div className="flex items-center gap-1 rounded-lg border p-1">
                      <Button variant="ghost" size="icon" className="size-8" onClick={() => void setQuantity(l.productId, l.quantity + 1)} aria-label="افزایش">
                        <Plus className="size-4" />
                      </Button>
                      <span className="w-8 text-center num text-sm">{toFa(l.quantity)}</span>
                      <Button variant="ghost" size="icon" className="size-8" onClick={() => void setQuantity(l.productId, l.quantity - 1)} aria-label="کاهش">
                        <Minus className="size-4" />
                      </Button>
                    </div>
                    <div className="w-28 shrink-0 text-sm font-semibold num">{formatToman(p.price * l.quantity)}</div>
                    <Button variant="ghost" size="icon" className="text-destructive" onClick={() => void remove(l.productId)} aria-label="حذف">
                      <Trash2 className="size-4" />
                    </Button>
                  </Card>
                );
              })}
          <Button variant="ghost" className="text-destructive" onClick={() => void clear()}>
            خالی کردن سبد
          </Button>
        </div>

        <Card className="h-fit p-5">
          <h2 className="font-semibold">خلاصه سفارش</h2>
          <div className="mt-4 flex justify-between text-sm">
            <span className="text-muted-foreground">جمع کل</span>
            <span className="num font-semibold">{formatToman(subtotal)}</span>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">کد تخفیف را در مرحله تسویه‌حساب وارد کنید.</p>
          <Button asChild className="mt-5 w-full">
            <Link to="/checkout">ادامه و تسویه‌حساب</Link>
          </Button>
        </Card>
      </div>
    </div>
  );
}
