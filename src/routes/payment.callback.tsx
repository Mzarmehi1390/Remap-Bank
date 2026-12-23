import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { verifyPayment } from "@/lib/orders.functions";
import { toFa } from "@/lib/format";

// Hand-written instead of a zod schema: this route config ships in the initial
// client chunk on every page, and a schema here pulled zod into that chunk.
type CallbackSearch = {
  Authority?: string | undefined;
  authority?: string | undefined;
  Status?: string | undefined;
  status?: string | undefined;
};
function callbackText(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}
function validateCallbackSearch(input: Record<string, unknown>): CallbackSearch {
  return {
    Authority: callbackText(input["Authority"]),
    authority: callbackText(input["authority"]),
    Status: callbackText(input["Status"]),
    status: callbackText(input["status"]),
  };
}

export const Route = createFileRoute("/payment/callback")({
  ssr: false,
  validateSearch: validateCallbackSearch,
  head: () => ({
    meta: [
      { title: "نتیجه پرداخت | بانک ریمپ" },
      { name: "description", content: "نتیجه تراکنش پرداخت سفارش شما در بانک ریمپ." },
      { property: "og:title", content: "نتیجه پرداخت | بانک ریمپ" },
      { property: "og:description", content: "بررسی وضعیت تراکنش زرین‌پال." },
    ],
  }),
  component: CallbackPage,
});

function CallbackPage() {
  const s = Route.useSearch();
  const authority = s.Authority ?? s.authority ?? "";
  const status = s.Status ?? s.status;
  const verify = useServerFn(verifyPayment);

  const result = useQuery({
    queryKey: ["verify-payment", authority, status],
    queryFn: () => verify({ data: { authority, ...(status ? { status } : {}) } }),
    enabled: authority.length > 5,
    retry: 1,
    staleTime: Infinity,
  });

  return (
    <div className="container-x flex justify-center py-12 sm:py-20">
      <div className="card-tech w-full max-w-lg border-2 border-ink">
        <div
          className={
            "flex items-center gap-3 border-b-2 border-ink px-6 py-3 font-mono text-[10px] tracking-[0.2em] " +
            (!authority || result.isError || (result.data && !result.data.ok)
              ? "bg-destructive text-destructive-foreground"
              : "bg-ink text-paper")
          }
          dir="ltr"
        >
          PAYMENT GATEWAY / VERIFY
        </div>
        <div className="space-y-4 p-8 text-center">
          {!authority ? (
            <>
              <XCircle className="mx-auto size-12 text-destructive" strokeWidth={1.4} />
              <h1 className="font-display text-xl font-bold">اطلاعات تراکنش ناقص است</h1>
              <p className="text-sm text-muted-foreground">شناسه تراکنش دریافت نشد.</p>
            </>
          ) : result.isPending ? (
            <>
              <Loader2 className="mx-auto size-12 animate-spin text-primary" strokeWidth={1.4} />
              <h1 className="font-display text-xl font-bold">در حال بررسی پرداخت…</h1>
              <p className="text-sm text-muted-foreground">این صفحه را نبندید.</p>
            </>
          ) : result.isError ? (
            <>
              <XCircle className="mx-auto size-12 text-destructive" strokeWidth={1.4} />
              <h1 className="font-display text-xl font-bold">بررسی پرداخت ناموفق بود</h1>
              <Button className="rounded-none" onClick={() => void result.refetch()}>
                تلاش مجدد
              </Button>
            </>
          ) : result.data?.ok ? (
            <>
              <CheckCircle2 className="mx-auto size-12 text-primary" strokeWidth={1.4} />
              <h1 className="font-display text-xl font-bold">پرداخت با موفقیت انجام شد</h1>
              <p className="text-sm leading-7 text-muted-foreground">
                سفارش شماره{" "}
                <span className="num font-semibold text-ink">
                  {toFa(result.data.orderNumber ?? "")}
                </span>
                {result.data.refId ? (
                  <>
                    {" "}
                    — کد پیگیری{" "}
                    <span className="num font-semibold text-ink">{toFa(result.data.refId)}</span>
                  </>
                ) : null}
              </p>
              <Button asChild className="rounded-none">
                <Link to="/account/orders">دانلود فایل‌ها</Link>
              </Button>
            </>
          ) : (
            <>
              <XCircle className="mx-auto size-12 text-destructive" strokeWidth={1.4} />
              <h1 className="font-display text-xl font-bold">پرداخت ناموفق بود</h1>
              <p className="text-sm text-muted-foreground">
                {result.data?.error ?? "تراکنش تأیید نشد."}
              </p>
              <div className="flex justify-center gap-2">
                <Button asChild variant="outline" className="rounded-none border-ink">
                  <Link to="/account/orders">سفارش‌های من</Link>
                </Button>
                <Button asChild className="rounded-none">
                  <Link to="/shop" search={{}}>
                    بازگشت به فروشگاه
                  </Link>
                </Button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
