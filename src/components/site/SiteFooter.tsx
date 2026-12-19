import { Link } from "@tanstack/react-router";
import { Cpu, Mail, Phone, Send } from "lucide-react";
import { toFa } from "@/lib/format";
import { useSiteSettings } from "@/hooks/use-site-data";

export function SiteFooter() {
  const { data } = useSiteSettings();
  const store = data?.store;
  return (
    <footer className="mt-20 border-t border-border/60 bg-surface/40">
      <div className="container-x grid gap-10 py-12 md:grid-cols-4">
        <div className="md:col-span-2">
          <div className="flex items-center gap-2 font-extrabold text-lg">
            <span className="grid size-9 place-items-center rounded-xl bg-primary text-primary-foreground">
              <Cpu className="size-5" />
            </span>
            {store?.name ?? "بانک ریمپ"}
          </div>
          <p className="mt-3 max-w-md text-sm leading-7 text-muted-foreground">
            {store?.tagline || "مرجع فایل‌های تخصصی ایسیو"} — فایل ریمپ، داموس و دامپ خام برای
            ایسیوهای رایج بازار ایران؛ تست‌شده، با دانلود فوری پس از پرداخت.
          </p>
        </div>
        <div>
          <h4 className="font-semibold">دسترسی سریع</h4>
          <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
            <li>
              <Link to="/shop" search={{}} className="hover:text-foreground">
                فروشگاه
              </Link>
            </li>
            <li>
              <Link to="/about" className="hover:text-foreground">
                درباره ما
              </Link>
            </li>
            <li>
              <Link to="/faq" className="hover:text-foreground">
                سوالات متداول
              </Link>
            </li>
            <li>
              <Link to="/terms" className="hover:text-foreground">
                قوانین و شرایط
              </Link>
            </li>
            <li>
              <Link to="/contact" className="hover:text-foreground">
                ارتباط با ما
              </Link>
            </li>
          </ul>
        </div>
        <div>
          <h4 className="font-semibold">ارتباط با ما</h4>
          <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
            {store?.phone && (
              <li className="flex items-center gap-2">
                <Phone className="size-4 text-primary" />
                <a href={`tel:${store.phone}`} className="num hover:text-foreground" dir="ltr">
                  {toFa(store.phone)}
                </a>
              </li>
            )}
            {store?.email && (
              <li className="flex items-center gap-2">
                <Mail className="size-4 text-primary" />
                <a href={`mailto:${store.email}`} className="hover:text-foreground" dir="ltr">
                  {store.email}
                </a>
              </li>
            )}
            {store?.telegram && (
              <li className="flex items-center gap-2">
                <Send className="size-4 text-primary" />
                <a
                  href={store.telegram}
                  target="_blank"
                  rel="noreferrer"
                  className="hover:text-foreground"
                >
                  تلگرام
                </a>
              </li>
            )}
          </ul>
        </div>
      </div>
      <div className="border-t border-border/60 py-4 text-center text-xs text-muted-foreground">
        © {toFa(new Date().getFullYear())} {store?.name ?? "بانک ریمپ"} — تمامی حقوق محفوظ است.
      </div>
    </footer>
  );
}
