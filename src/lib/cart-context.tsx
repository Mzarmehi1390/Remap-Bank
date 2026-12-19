import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "./auth-context";
import { getProductsByIds, type PublicProduct } from "./catalog.functions";

export type CartLine = { productId: string; quantity: number };
const LS_KEY = "br_cart_v1";

type CartState = {
  lines: CartLine[];
  products: PublicProduct[];
  loadingProducts: boolean;
  count: number;
  subtotal: number;
  has: (productId: string) => boolean;
  add: (productId: string, quantity?: number) => Promise<void>;
  remove: (productId: string) => Promise<void>;
  setQuantity: (productId: string, quantity: number) => Promise<void>;
  clear: () => Promise<void>;
  wishlist: Set<string>;
  toggleWishlist: (productId: string) => Promise<void>;
};

const CartContext = createContext<CartState | null>(null);

function readLocal(): CartLine[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(LS_KEY);
    const parsed = raw ? (JSON.parse(raw) as CartLine[]) : [];
    return Array.isArray(parsed)
      ? parsed
          .filter(
            (l) =>
              l &&
              typeof l.productId === "string" &&
              typeof l.quantity === "number" &&
              l.quantity > 0,
          )
          .map((l) => ({ productId: l.productId, quantity: Math.min(10, Math.floor(l.quantity)) }))
      : [];
  } catch {
    return [];
  }
}
function writeLocal(lines: CartLine[]) {
  if (typeof window !== "undefined") window.localStorage.setItem(LS_KEY, JSON.stringify(lines));
}

export function CartProvider({ children }: { children: ReactNode }) {
  const { user, loading: authLoading } = useAuth();
  const qc = useQueryClient();
  const [lines, setLines] = useState<CartLine[]>([]);
  const [wishlist, setWishlist] = useState<Set<string>>(new Set());
  const mergedFor = useRef<string | null>(null);

  // hydrate local cart after mount (guest)
  useEffect(() => {
    if (!user) setLines(readLocal());
  }, [user]);

  // signed-in: merge local → server, then load server cart & wishlist
  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      mergedFor.current = null;
      setWishlist(new Set());
      return;
    }
    if (mergedFor.current === user.id) return;
    mergedFor.current = user.id;
    (async () => {
      const local = readLocal();
      if (local.length) {
        await supabase.from("cart_items").upsert(
          local.map((l) => ({ user_id: user.id, product_id: l.productId, quantity: l.quantity })),
          { onConflict: "user_id,product_id" },
        );
        writeLocal([]);
      }
      const [{ data: cart }, { data: wl }] = await Promise.all([
        supabase.from("cart_items").select("product_id, quantity").eq("user_id", user.id),
        supabase.from("wishlist_items").select("product_id").eq("user_id", user.id),
      ]);
      setLines((cart ?? []).map((c) => ({ productId: c.product_id, quantity: c.quantity })));
      setWishlist(new Set((wl ?? []).map((w) => w.product_id)));
    })();
  }, [user, authLoading]);

  const ids = useMemo(() => lines.map((l) => l.productId).sort(), [lines]);
  const productsQuery = useQuery({
    queryKey: ["cart-products", ids],
    queryFn: () => getProductsByIds({ data: { ids } }),
    enabled: ids.length > 0,
    staleTime: 60_000,
  });
  const products = ids.length ? (productsQuery.data ?? []) : [];

  // drop lines whose products vanished
  useEffect(() => {
    if (!productsQuery.data || ids.length === 0) return;
    const valid = new Set(productsQuery.data.map((p) => p.id));
    if (lines.some((l) => !valid.has(l.productId))) {
      const next = lines.filter((l) => valid.has(l.productId));
      setLines(next);
      if (!user) writeLocal(next);
      else
        void supabase
          .from("cart_items")
          .delete()
          .eq("user_id", user.id)
          .not("product_id", "in", `(${[...valid].map((v) => `"${v}"`).join(",")})`);
    }
  }, [productsQuery.data, ids.length, lines, user]);

  const persist = useCallback(
    async (next: CartLine[], changed?: CartLine, removed?: string) => {
      setLines(next);
      if (!user) {
        writeLocal(next);
        return;
      }
      if (removed)
        await supabase.from("cart_items").delete().eq("user_id", user.id).eq("product_id", removed);
      if (changed)
        await supabase
          .from("cart_items")
          .upsert(
            { user_id: user.id, product_id: changed.productId, quantity: changed.quantity },
            { onConflict: "user_id,product_id" },
          );
    },
    [user],
  );

  const add = useCallback(
    async (productId: string, quantity = 1) => {
      const existing = lines.find((l) => l.productId === productId);
      const line = { productId, quantity: Math.min(10, (existing?.quantity ?? 0) + quantity) };
      const next = existing
        ? lines.map((l) => (l.productId === productId ? line : l))
        : [...lines, line];
      await persist(next, line);
      toast.success("به سبد خرید اضافه شد");
    },
    [lines, persist],
  );
  const remove = useCallback(
    async (productId: string) =>
      persist(
        lines.filter((l) => l.productId !== productId),
        undefined,
        productId,
      ),
    [lines, persist],
  );
  const setQuantity = useCallback(
    async (productId: string, quantity: number) => {
      if (quantity <= 0) return remove(productId);
      const line = { productId, quantity: Math.min(10, quantity) };
      await persist(
        lines.map((l) => (l.productId === productId ? line : l)),
        line,
      );
    },
    [lines, persist, remove],
  );
  const clear = useCallback(async () => {
    setLines([]);
    writeLocal([]);
    if (user) await supabase.from("cart_items").delete().eq("user_id", user.id);
    qc.removeQueries({ queryKey: ["cart-products"] });
  }, [user, qc]);

  const toggleWishlist = useCallback(
    async (productId: string) => {
      if (!user) {
        toast.info("برای افزودن به علاقه‌مندی‌ها وارد شوید");
        return;
      }
      const next = new Set(wishlist);
      if (next.has(productId)) {
        next.delete(productId);
        setWishlist(next);
        const { error } = await supabase
          .from("wishlist_items")
          .delete()
          .eq("user_id", user.id)
          .eq("product_id", productId);
        if (error) toast.error("حذف از علاقه‌مندی‌ها ناموفق بود");
      } else {
        next.add(productId);
        setWishlist(next);
        const { error } = await supabase
          .from("wishlist_items")
          .insert({ user_id: user.id, product_id: productId });
        if (error) toast.error("افزودن به علاقه‌مندی‌ها ناموفق بود");
        else toast.success("به علاقه‌مندی‌ها اضافه شد");
      }
      qc.invalidateQueries({ queryKey: ["wishlist"] });
    },
    [user, wishlist, qc],
  );

  const subtotal = lines.reduce(
    (s, l) => s + (products.find((p) => p.id === l.productId)?.price ?? 0) * l.quantity,
    0,
  );

  const value: CartState = {
    lines,
    products,
    loadingProducts: ids.length > 0 && productsQuery.isPending,
    count: lines.reduce((s, l) => s + l.quantity, 0),
    subtotal,
    has: (id) => lines.some((l) => l.productId === id),
    add,
    remove,
    setQuantity,
    clear,
    wishlist,
    toggleWishlist,
  };
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartState {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used within CartProvider");
  return ctx;
}
