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
import { useAuth } from "./auth-context";
import { getProductsByIds, type PublicProduct } from "./catalog.functions";
import {
  apiAccountCart,
  apiAddWishlist,
  apiClearCart,
  apiMergeCart,
  apiPruneCart,
  apiRemoveCartItem,
  apiRemoveWishlist,
  apiSetCartItem,
} from "./api";

export type CartLine = { productId: string; quantity: number };
const LS_KEY = "br_cart_v1";
// Mirrors "the cart is empty / has lines" for /cart's server render, which
// cannot read localStorage (see getCartHint in cart.functions.ts).
const CART_HINT_COOKIE = "br_cart";

type CartState = {
  lines: CartLine[];
  products: PublicProduct[];
  ready: boolean;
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
  const [ready, setReady] = useState(false);
  const mergedFor = useRef<string | null>(null);

  // guest: hydrate the local cart. signed-in: merge local → server, then load server cart & wishlist.
  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      mergedFor.current = null;
      setLines(readLocal());
      setWishlist(new Set());
      setReady(true);
      return;
    }
    if (mergedFor.current === user.id) {
      setReady(true);
      return;
    }
    mergedFor.current = user.id;
    setReady(false);
    (async () => {
      try {
        const local = readLocal();
        if (local.length) {
          try {
            await apiMergeCart(local);
            writeLocal([]);
          } catch {
            // e.g. a product from an older catalog; drop the stale local lines and use the server cart.
            writeLocal([]);
          }
        }
        const data = await apiAccountCart();
        setLines(data.cart);
        setWishlist(new Set(data.wishlist));
      } catch (e) {
        console.error(e);
      } finally {
        setReady(true);
      }
    })();
  }, [user, authLoading]);

  // Keep the cookie hint in step with the cart so /cart's server HTML can show
  // the empty-cart card (LCP on the first paint) instead of a skeleton.
  useEffect(() => {
    if (!ready) return;
    document.cookie = `${CART_HINT_COOKIE}=${lines.length ? "1" : "0"}; path=/; max-age=31536000; samesite=lax`;
  }, [lines, ready]);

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
      else void apiPruneCart([...valid]).catch((e) => console.error(e));
    }
  }, [productsQuery.data, ids.length, lines, user]);

  const persist = useCallback(
    async (next: CartLine[], changed?: CartLine, removed?: string) => {
      setLines(next);
      if (!user) {
        writeLocal(next);
        return;
      }
      try {
        if (removed) await apiRemoveCartItem(removed);
        if (changed) await apiSetCartItem(changed.productId, changed.quantity);
      } catch (e) {
        console.error(e);
        toast.error("ذخیره سبد خرید ناموفق بود");
      }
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
    if (user) {
      try {
        await apiClearCart();
      } catch (e) {
        console.error(e);
      }
    }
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
        try {
          await apiRemoveWishlist(productId);
        } catch {
          setWishlist(wishlist);
          toast.error("حذف از علاقه‌مندی‌ها ناموفق بود");
        }
      } else {
        next.add(productId);
        setWishlist(next);
        try {
          await apiAddWishlist(productId);
          toast.success("به علاقه‌مندی‌ها اضافه شد");
        } catch {
          setWishlist(wishlist);
          toast.error("افزودن به علاقه‌مندی‌ها ناموفق بود");
        }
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
    ready,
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
