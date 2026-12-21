import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import {
  Heart,
  LogOut,
  Menu,
  Package,
  Search,
  ShoppingCart,
  ShieldCheck,
  User,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetTrigger, SheetTitle } from "@/components/ui/sheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuth } from "@/lib/auth-context";
import { useCart } from "@/lib/cart-context";
import { toFa } from "@/lib/format";
import { useCatalogMeta, useCmsNavigation } from "@/hooks/use-site-data";
import { toast } from "sonner";

const staticLinks = [
  { to: "/blog", label: "مجله" },
  { to: "/about", label: "درباره ما" },
  { to: "/faq", label: "سوالات متداول" },
  { to: "/contact", label: "ارتباط با ما" },
] as const;

function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" aria-hidden="true" className={className} fill="none">
      <rect x="9" y="9" width="22" height="22" stroke="currentColor" strokeWidth="2.2" />
      <rect x="15.5" y="15.5" width="9" height="9" fill="var(--color-primary)" />
      <g stroke="currentColor" strokeWidth="2.2" strokeLinecap="square">
        <path d="M9 15H3M9 25H3M31 15h6M31 25h6" />
        <path d="M15 9V3M25 9V3M15 31v6M25 31v6" />
      </g>
    </svg>
  );
}

export function SiteHeader() {
  const { user, profile, isAdmin, signOut, loading } = useAuth();
  const { count } = useCart();
  const navigate = useNavigate();
  const meta = useCatalogMeta();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);

  function onSearch(e: FormEvent) {
    e.preventDefault();
    const term = q.trim();
    setOpen(false);
    navigate({ to: "/shop", search: term ? { q: term } : {} });
  }

  async function handleSignOut() {
    await signOut();
    toast.success("از حساب خارج شدید");
    navigate({ to: "/" });
  }

  const cmsNav = useCmsNavigation();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const categories = mounted ? (meta.data?.categories ?? []) : [];
  // CMS header menu replaces the static links only when one is assigned; otherwise fallback stays.
  const headerMenu = mounted && cmsNav.data?.header?.length ? cmsNav.data.header : null;

  return (
    <header className="sticky top-0 z-40">
      {/* Utility strip */}
      <div className="ink-panel hidden h-7 items-center md:flex">
        <div className="container-x flex items-center justify-between font-mono text-[10px] tracking-[0.16em] text-paper/70">
          <span className="flex items-center gap-3">
            <span className="inline-block size-1.5 animate-pulse-soft bg-primary" />
            <span dir="ltr">ECU FILE EXCHANGE — REMAP.BANK</span>
          </span>
          <span className="flex items-center gap-4">
            <span dir="ltr">PAYMENT / ZARINPAL</span>
            <span className="text-paper/30">|</span>
            <span>دانلود فوری پس از پرداخت</span>
          </span>
        </div>
      </div>

      {/* Main bar */}
      <div className="border-b-2 border-ink bg-background/95 backdrop-blur-sm">
        <div className="container-x flex h-16 items-center gap-3">
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="rounded-none xl:hidden"
                aria-label="منو"
              >
                <Menu />
              </Button>
            </SheetTrigger>
            <SheetContent
              side="right"
              className="w-80 overflow-y-auto border-r-2 border-ink bg-card"
            >
              <SheetTitle className="flex items-center gap-2 font-display">
                <BrandMark className="size-7 text-ink" /> بانک ریمپ
              </SheetTitle>
              <form onSubmit={onSearch} className="mt-4 flex gap-2">
                <Input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="جستجوی مدل ایسیو…"
                  className="rounded-none bg-background"
                />
                <Button type="submit" size="icon" className="rounded-none" aria-label="جستجو">
                  <Search />
                </Button>
              </form>
              <nav className="mt-6 flex flex-col text-sm">
                <Link
                  to="/shop"
                  search={{}}
                  onClick={() => setOpen(false)}
                  className="flex items-center gap-3 border-b border-border py-2.5 font-semibold"
                >
                  <span className="font-mono text-[10px] text-primary">00</span> همه محصولات
                </Link>
                {categories.map((c, i) => (
                  <Link
                    key={c.id}
                    to="/shop"
                    search={{ category: c.slug }}
                    onClick={() => setOpen(false)}
                    className="flex items-center gap-3 border-b border-border py-2.5"
                  >
                    <span className="font-mono text-[10px] text-muted-foreground">
                      {toFa(String(i + 1).padStart(2, "0"))}
                    </span>
                    {c.name}
                  </Link>
                ))}
                <div className="h-4" />
                {headerMenu
                  ? headerMenu.map((item) => (
                      <a
                        key={`${item.label}-${item.url}`}
                        href={item.url}
                        onClick={() => setOpen(false)}
                        className="border-b border-border py-2.5 text-muted-foreground"
                      >
                        {item.label}
                      </a>
                    ))
                  : staticLinks.map((l) => (
                      <Link
                        key={l.to}
                        to={l.to}
                        onClick={() => setOpen(false)}
                        className="border-b border-border py-2.5 text-muted-foreground"
                      >
                        {l.label}
                      </Link>
                    ))}
              </nav>
            </SheetContent>
          </Sheet>

          <Link to="/" className="flex shrink-0 items-center gap-2.5">
            <BrandMark className="size-8 text-ink" />
            <span className="leading-none">
              <span className="block font-display text-lg font-bold tracking-tight">بانک ریمپ</span>
              <span
                className="mt-0.5 hidden font-mono text-[9px] tracking-[0.22em] text-muted-foreground sm:block"
                dir="ltr"
              >
                REMAP BANK
              </span>
            </span>
          </Link>

          <nav className="ms-6 hidden items-center xl:flex">
            <Link
              to="/shop"
              search={{}}
              className="relative border-s border-border px-3 py-1.5 text-sm text-muted-foreground transition hover:text-ink"
              activeProps={{ className: "text-ink font-semibold" }}
            >
              فروشگاه
            </Link>
            {categories.map((c) => (
              <Link
                key={c.id}
                to="/shop"
                search={{ category: c.slug }}
                className="whitespace-nowrap border-s border-border px-3 py-1.5 text-sm text-muted-foreground transition hover:text-ink"
              >
                {c.name}
              </Link>
            ))}
            {headerMenu
              ? headerMenu.map((item) => {
                  const external = /^https?:\/\//i.test(item.url);
                  return (
                    <a
                      key={`${item.label}-${item.url}`}
                      href={item.url}
                      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                      className="whitespace-nowrap border-s border-border px-3 py-1.5 text-sm text-muted-foreground transition hover:text-ink"
                    >
                      {item.label}
                    </a>
                  );
                })
              : staticLinks.map((l) => (
                  <Link
                    key={l.to}
                    to={l.to}
                    className="whitespace-nowrap border-s border-border px-3 py-1.5 text-sm text-muted-foreground transition hover:text-ink"
                    activeProps={{ className: "text-ink font-semibold" }}
                  >
                    {l.label}
                  </Link>
                ))}
          </nav>

          <form onSubmit={onSearch} className="ms-auto hidden w-full max-w-[220px] md:block">
            <div className="relative">
              <Search className="pointer-events-none absolute right-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="مدل، خودرو یا ایسیو…"
                className="h-9 rounded-none border-ink/30 bg-card pr-8 font-mono text-xs shadow-none focus-visible:border-primary focus-visible:ring-0"
                aria-label="جستجو"
              />
            </div>
          </form>

          <div className="flex items-center gap-1 md:ms-2 ms-auto">
            <Button
              variant="ghost"
              size="icon"
              asChild
              aria-label="سبد خرید"
              className="relative rounded-none"
            >
              <Link to="/cart">
                <ShoppingCart />
                {count > 0 && (
                  <span className="absolute -top-0.5 -left-0.5 grid h-4 min-w-4 place-items-center bg-primary px-1 font-mono text-[10px] font-bold text-primary-foreground num">
                    {toFa(count)}
                  </span>
                )}
              </Link>
            </Button>
            {loading ? (
              <div className="size-9 animate-pulse-soft bg-muted" />
            ) : user ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="sm" className="gap-2 rounded-none border-ink/40">
                    <User className="size-4" />
                    <span className="hidden max-w-24 truncate sm:inline">
                      {profile?.full_name || user.email}
                    </span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-52 rounded-none border-ink/30">
                  <DropdownMenuLabel className="truncate font-mono text-[10px] text-muted-foreground">
                    {user.email}
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem asChild>
                    <Link to="/account">
                      <User /> حساب کاربری
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link to="/account/orders">
                      <Package /> سفارش‌ها و دانلودها
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link to="/account/wishlist">
                      <Heart /> علاقه‌مندی‌ها
                    </Link>
                  </DropdownMenuItem>
                  {isAdmin && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem asChild>
                        <Link to="/admin">
                          <ShieldCheck /> پنل مدیریت
                        </Link>
                      </DropdownMenuItem>
                    </>
                  )}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={handleSignOut}
                    className="text-destructive focus:text-destructive"
                  >
                    <LogOut /> خروج
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <Button size="sm" asChild className="rounded-none">
                <Link to="/auth" search={{}}>
                  ورود / ثبت‌نام
                </Link>
              </Button>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
