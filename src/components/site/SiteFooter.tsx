import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Mail, Phone, Send } from "lucide-react";
import { toFa } from "@/lib/format";
import { useCmsNavigation, useSiteSettings } from "@/hooks/use-site-data";

export function SiteFooter() {
  const { data } = useSiteSettings();
  const cmsNav = useCmsNavigation();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const footerMenu = mounted && cmsNav.data?.footer?.length ? cmsNav.data.footer : null;
  const store = data?.store;
  const name = store?.name ?? "بانک ریمپ";
  return (
    <footer className="ink-panel relative mt-20 overflow-hidden border-t-4 border-primary">
      <div className="hazard absolute inset-x-0 top-0 h-2 opacity-20" aria-hidden="true" />
      <div className="container-x grid gap-10 py-14 md:grid-cols-12">
        <div className="md:col-span-5">
          <div className="font-display text-4xl font-bold leading-none tracking-tight sm:text-5xl">
            {name}
          </div>
          <div className="mt-2 font-mono text-[11px] tracking-[0.32em] text-primary" dir="ltr">
            REMAP BANK / ECU FILE ARCHIVE
          </div>
          <p className="mt-5 max-w-md text-sm leading-7 text-paper/65">
            {store?.tagline || "مرجع فایل‌های تخصصی ایسیو"} — فایل ریمپ، داموس و دامپ خام برای
            ایسیوهای رایج بازار ایران؛ تست‌شده، با دانلود فوری پس از پرداخت.
          </p>
          <div className="mt-6 flex flex-wrap gap-2 font-mono text-[10px] tracking-widest text-paper/50">
            <span className="border border-paper/20 px-2 py-1">RMP</span>
            <span className="border border-paper/20 px-2 py-1">DAMOS</span>
            <span className="border border-paper/20 px-2 py-1">DUMP</span>
            <span className="border border-paper/20 px-2 py-1">CHECKSUM</span>
          </div>
        </div>
        <div className="md:col-span-3">
          <h4 className="eyebrow text-paper/45">Index / دسترسی</h4>
          <ul className="mt-4 space-y-2.5 text-sm text-paper/75">
            {footerMenu ? (
              footerMenu.map((item) => {
                const external = /^https?:\/\//i.test(item.url);
                return (
                  <li key={`${item.label}-${item.url}`}>
                    <a
                      href={item.url}
                      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                      className="transition hover:text-primary"
                    >
                      {item.label}
                    </a>
                  </li>
                );
              })
            ) : (
              <>
                <li>
                  <Link to="/shop" search={{}} className="transition hover:text-primary">
                    فروشگاه
                  </Link>
                </li>
                <li>
                  <Link to="/blog" search={{}} className="transition hover:text-primary">
                    مجله
                  </Link>
                </li>
                <li>
                  <Link to="/about" className="transition hover:text-primary">
                    درباره ما
                  </Link>
                </li>
                <li>
                  <Link to="/faq" className="transition hover:text-primary">
                    سوالات متداول
                  </Link>
                </li>
                <li>
                  <Link to="/terms" className="transition hover:text-primary">
                    قوانین و شرایط
                  </Link>
                </li>
                <li>
                  <Link to="/contact" className="transition hover:text-primary">
                    ارتباط با ما
                  </Link>
                </li>
              </>
            )}
          </ul>
        </div>
        <div className="md:col-span-4">
          <h4 className="eyebrow text-paper/45">Contact / ارتباط</h4>
          <ul className="mt-4 space-y-3 text-sm text-paper/75">
            {store?.phone && (
              <li className="flex items-center gap-2.5">
                <Phone className="size-4 text-primary" />
                <a
                  href={`tel:${store.phone}`}
                  className="num transition hover:text-primary"
                  dir="ltr"
                >
                  {toFa(store.phone)}
                </a>
              </li>
            )}
            {store?.email && (
              <li className="flex items-center gap-2.5">
                <Mail className="size-4 text-primary" />
                <a
                  href={`mailto:${store.email}`}
                  className="transition hover:text-primary"
                  dir="ltr"
                >
                  {store.email}
                </a>
              </li>
            )}
            {store?.telegram && (
              <li className="flex items-center gap-2.5">
                <Send className="size-4 text-primary" />
                <a
                  href={store.telegram}
                  target="_blank"
                  rel="noreferrer"
                  className="transition hover:text-primary"
                >
                  تلگرام
                </a>
              </li>
            )}
          </ul>
        </div>
      </div>
      <div className="border-t border-paper/12">
        <div className="container-x flex flex-col items-center justify-between gap-2 py-4 font-mono text-[10px] tracking-wider text-paper/45 sm:flex-row">
          <span>
            © {toFa(new Date().getFullYear())} {name} — تمامی حقوق محفوظ است.
          </span>
          <span dir="ltr">DESIGNED AS A TECHNICAL ARCHIVE — v2</span>
        </div>
      </div>
    </footer>
  );
}
