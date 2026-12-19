import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { verifyPayment } from "@/lib/orders.functions";
import { toFa } from "@/lib/format";

const searchSchema = z.object({
  Authority: z.string().optional(),
  authority: z.string().optional(),
  Status: z.string().optional(),
  status: z.string().optional(),
});

export const Route = createFileRoute("/payment/callback")({
  ssr: false,
  validateSearch: (s: Record<string, unknown>) => searchSchema.parse(s),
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
    <div className="container-x flex justify-center py-16">
      <Card className="w-full max-w-lg">
        <CardContent className="space-y-4 p-8 text-center">
          {!authority ? (
            <>
              <XCircle className="mx-auto size-12 text-destructive" />
              <h1 className="text-xl font-bold">اطلاعات تراکنش ناقص است</h1>
              <p className="text-sm text-muted-foreground">شناسه تراکنش دریافت نشد.</p>
            </>
          ) : result.isPending ? (
            <>
              <Loader2 className="mx-auto size-12 animate-spin text-primary" />
              <h1 className="text-xl font-bold">در حال بررسی پرداخت…</h1>
              <p className="text-sm text-muted-foreground">این صفحه را نبندید.</p>
            </>
          ) : result.isError ? (
            <>
              <XCircle className="mx-auto size-12 text-destructive" />
              <h1 className="text-xl font-bold">بررسی پرداخت ناموفق بود</h1>
              <Button onClick={() => void result.refetch()}>تلاش مجدد</Button>
            </>
          ) : result.data?.ok ? (
            <>
              <CheckCircle2 className="mx-auto size-12 text-primary" />
              <h1 className="text-xl font-bold">پرداخت با موفقیت انجام شد</h1>
              <p className="text-sm text-muted-foreground">
                سفارش شماره{" "}
                <span className="num font-semibold">{toFa(result.data.orderNumber ?? "")}</span>
                {result.data.refId ? (
                  <>
                    {" "}
                    — کد پیگیری <span className="num font-semibold">{toFa(result.data.refId)}</span>
                  </>
                ) : null}
              </p>
              <Button asChild>
                <Link to="/account/orders">دانلود فایل‌ها</Link>
              </Button>
            </>
          ) : (
            <>
              <XCircle className="mx-auto size-12 text-destructive" />
              <h1 className="text-xl font-bold">پرداخت ناموفق بود</h1>
              <p className="text-sm text-muted-foreground">
                {result.data?.error ?? "تراکنش تأیید نشد."}
              </p>
              <div className="flex justify-center gap-2">
                <Button asChild variant="outline">
                  <Link to="/account/orders">سفارش‌های من</Link>
                </Button>
                <Button asChild>
                  <Link to="/shop" search={{}}>
                    بازگشت به فروشگاه
                  </Link>
                </Button>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
