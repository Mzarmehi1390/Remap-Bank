import { createServerFn } from "@tanstack/react-start";

// The cart lives in localStorage (guests) or the database (signed-in users), so
// the server render of /cart cannot read it. CartProvider mirrors "the cart is
// empty" (0) or "has lines" (1) into the `br_cart` cookie; this reads that hint
// so the cart page can put the empty-cart card in the SSR HTML instead of a
// skeleton that only turns into text after hydration (a missing cookie counts
// as empty: a visitor with no cookie cannot have a localStorage cart yet).
export const getCartHint = createServerFn({ method: "GET" }).handler(async () => {
  try {
    const { getRequest } = await import("@tanstack/react-start/server");
    const cookie = getRequest().headers.get("cookie") ?? "";
    return /(?:^|;\s*)br_cart=1(?:;|$)/.test(cookie) ? 1 : 0;
  } catch {
    return 0;
  }
});
