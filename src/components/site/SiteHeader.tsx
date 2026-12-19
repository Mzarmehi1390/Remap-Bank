import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import {
  Cpu,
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
import { useCatalogMeta } from "@/hooks/use-site-data";
import { toast } from "sonner";

const staticLinks = [
  { to: "/about", label: "درباره ما" },
  { to: "/faq", label: "سوالات متداول" },
  { to: "/contact", label: "ارتباط با ما" },
] as const;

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

  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const categories = mounted ? (meta.data?.categories ?? []) : [];

  return (
    <header className="sticky top-0 z-40 border-b border-border/60 bg-background/80 backdrop-blur-xl">
      <div className="container-x flex h-16 items-center gap-3">
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger asChild>
            <Button variant="ghost" size="icon" className="lg:hidden" aria-label="منو">
              <Menu />
            </Button>
          </SheetTrigger>
          <SheetContent side="right" className="w-80 overflow-y-auto">
            <SheetTitle className="flex items-center gap-2">
              <Cpu className="text-primary" /> بانک ریمپ
            </SheetTitle>
            <form onSubmit={onSearch} className="mt-4 flex gap-2">
              <Input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="جستجوی مدل ایسیو…"
              />
              <Button type="submit" size="icon" aria-label="جستجو">
                <Search />
              </Button>
            </form>
            <nav className="mt-6 flex flex-col gap-1 text-sm">
              <Link
                to="/shop"
                search={{}}
                onClick={() => setOpen(false)}
                className="rounded-lg px-3 py-2 hover:bg-accent"
              >
                همه محصولات
              </Link>
              {categories.map((c) => (
                <Link
                  key={c.id}
                  to="/shop"
                  search={{ category: c.slug }}
                  onClick={() => setOpen(false)}
                  className="rounded-lg px-3 py-2 hover:bg-accent"
                >
                  {c.name}
                </Link>
              ))}
              <div className="my-2 border-t" />
              {staticLinks.map((l) => (
                <Link
                  key={l.to}
                  to={l.to}
                  onClick={() => setOpen(false)}
                  className="rounded-lg px-3 py-2 hover:bg-accent"
                >
                  {l.label}
                </Link>
              ))}
            </nav>
          </SheetContent>
        </Sheet>

        <Link to="/" className="flex items-center gap-2 font-extrabold tracking-tight">
          <span className="grid size-9 place-items-center rounded-xl bg-primary text-primary-foreground shadow-glow">
            <Cpu className="size-5" />
          </span>
          <span className="hidden sm:inline text-lg">بانک ریمپ</span>
        </Link>

        <nav className="hidden lg:flex items-center gap-1 text-sm ms-4">
          <Link
            to="/shop"
            search={{}}
            className="whitespace-nowrap rounded-lg px-3 py-2 text-muted-foreground transition hover:bg-accent hover:text-foreground"
            activeProps={{ className: "text-foreground" }}
          >
            فروشگاه
          </Link>
          {categories.map((c) => (
            <Link
              key={c.id}
              to="/shop"
              search={{ category: c.slug }}
              className="whitespace-nowrap rounded-lg px-3 py-2 text-muted-foreground transition hover:bg-accent hover:text-foreground"
            >
              {c.name}
            </Link>
          ))}
          {staticLinks.map((l) => (
            <Link
              key={l.to}
              to={l.to}
              className="whitespace-nowrap rounded-lg px-3 py-2 text-muted-foreground transition hover:bg-accent hover:text-foreground"
              activeProps={{ className: "text-foreground" }}
            >
              {l.label}
            </Link>
          ))}
        </nav>

        <form
          onSubmit={onSearch}
          className="ms-auto hidden md:flex w-full max-w-xs items-center gap-2"
        >
          <div className="relative w-full">
            <Search className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="جستجوی مدل، خودرو یا ایسیو…"
              className="pr-9 bg-surface"
              aria-label="جستجو"
            />
          </div>
        </form>

        <div className="flex items-center gap-1 md:ms-0 ms-auto">
          <Button variant="ghost" size="icon" asChild aria-label="سبد خرید" className="relative">
            <Link to="/cart">
              <ShoppingCart />
              {count > 0 && (
                <span className="absolute -top-1 -left-1 grid min-w-5 h-5 place-items-center rounded-full bg-primary px-1 text-[11px] font-bold text-primary-foreground num">
                  {toFa(count)}
                </span>
              )}
            </Link>
          </Button>
          {loading ? (
            <div className="size-9 rounded-full bg-muted animate-pulse-soft" />
          ) : user ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="secondary" size="sm" className="gap-2">
                  <User className="size-4" />
                  <span className="hidden sm:inline max-w-28 truncate">
                    {profile?.full_name || user.email}
                  </span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                <DropdownMenuLabel className="truncate text-xs text-muted-foreground">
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
            <Button size="sm" asChild>
              <Link to="/auth" search={{}}>
                ورود / ثبت‌نام
              </Link>
            </Button>
          )}
        </div>
      </div>
    </header>
  );
}
