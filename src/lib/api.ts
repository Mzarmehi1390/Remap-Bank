/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  customSignUp,
  customSignIn,
  customSignOut,
  customMe,
  customGetProfile,
  customUpdateProfile,
  customChangePassword,
  customRequestPasswordReset,
  customResetPassword,
} from "./custom-auth.functions";
import {
  accountGetCart,
  accountMergeCart,
  accountSetCartItem,
  accountRemoveCartItem,
  accountPruneCart,
  accountClearCart,
  accountAddWishlist,
  accountRemoveWishlist,
  accountIsPurchased,
  accountListOrders,
  type MyOrder,
} from "./account.functions";
import {
  adminMeta,
  adminListProducts,
  adminGetProduct,
  adminSaveProduct,
  adminDeleteProduct,
  adminListCoupons,
  adminCreateCoupon,
  adminToggleCoupon,
  adminDeleteCoupon,
  adminListOrders,
  adminListUsers,
  adminListMessages,
  adminSetMessageRead,
  adminDeleteMessage,
  adminGetSettings,
  adminSaveSetting,
  adminAddFaq,
  adminUpdateFaq,
  adminToggleFaq,
  adminDeleteFaq,
  type AdminProductRow,
  type AdminCoupon,
  type AdminOrder,
  type AdminUser,
  type AdminFaq,
} from "./admin.functions";

export type { MyOrder, AdminProductRow, AdminCoupon, AdminOrder, AdminUser, AdminFaq };

export type Profile = {
  id: string;
  email: string | null;
  full_name: string | null;
  mobile: string | null;
  is_active: boolean;
};

function errMessage(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

// ===== Auth =====
export async function apiAuthMe(): Promise<{
  id: string;
  email: string | null;
  isAdmin: boolean;
  cmsRole: "admin" | "editor" | "author" | null;
} | null> {
  const r = await customMe();
  const roles = r.roles ?? [];
  const cmsRole = roles.includes("admin")
    ? "admin"
    : roles.includes("editor")
      ? "editor"
      : roles.includes("author")
        ? "author"
        : null;
  return r.user
    ? { id: r.user.id, email: r.user.email, isAdmin: roles.includes("admin"), cmsRole }
    : null;
}

export async function apiSignIn(email: string, password: string): Promise<void> {
  try {
    await customSignIn({ data: { email, password } });
  } catch (e) {
    throw new Error(errMessage(e));
  }
}

export async function apiSignUp(
  fullName: string,
  email: string,
  password: string,
): Promise<{ needsEmailConfirm: boolean }> {
  try {
    await customSignUp({ data: { fullName, email, password } });
  } catch (e) {
    throw new Error(errMessage(e));
  }
  return { needsEmailConfirm: false };
}

export async function apiSignOut(): Promise<void> {
  await customSignOut();
}

export async function apiGetProfile(userId: string): Promise<Profile | null> {
  void userId;
  try {
    const p = await customGetProfile();
    return p ?? null;
  } catch {
    return null;
  }
}

export async function apiUpdateProfile(
  userId: string,
  input: { fullName: string; mobile: string | null },
): Promise<void> {
  void userId;
  await customUpdateProfile({ data: input });
}

export async function apiChangePassword(
  userId: string,
  email: string | null,
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  void userId;
  void email;
  try {
    await customChangePassword({
      data: { currentPassword, newPassword },
    });
  } catch (e) {
    throw new Error(errMessage(e));
  }
}

export async function apiRequestPasswordReset(email: string): Promise<{ mailConfigured: boolean }> {
  try {
    const r = await customRequestPasswordReset({ data: { email } });
    return { mailConfigured: r.mailConfigured };
  } catch (e) {
    throw new Error(errMessage(e));
  }
}

export async function apiResetPassword(token: string, newPassword: string): Promise<void> {
  try {
    await customResetPassword({ data: { token, newPassword } });
  } catch (e) {
    throw new Error(errMessage(e));
  }
}

// ===== Account cart / wishlist / orders =====
export async function apiAccountCart(): Promise<{
  cart: { productId: string; quantity: number }[];
  wishlist: string[];
}> {
  try {
    return await accountGetCart();
  } catch (e) {
    console.error(e);
    return { cart: [], wishlist: [] };
  }
}

export async function apiMergeCart(
  items: { productId: string; quantity: number }[],
): Promise<void> {
  if (!items.length) return;
  await accountMergeCart({ data: { items } });
}

export async function apiSetCartItem(productId: string, quantity: number): Promise<void> {
  await accountSetCartItem({ data: { productId, quantity } });
}

export async function apiRemoveCartItem(productId: string): Promise<void> {
  await accountRemoveCartItem({ data: { productId } });
}

export async function apiPruneCart(keepIds: string[]): Promise<void> {
  await accountPruneCart({ data: { keepIds } });
}

export async function apiClearCart(): Promise<void> {
  await accountClearCart();
}

export async function apiAddWishlist(productId: string): Promise<void> {
  await accountAddWishlist({ data: { productId } });
}

export async function apiRemoveWishlist(productId: string): Promise<void> {
  await accountRemoveWishlist({ data: { productId } });
}

export async function apiIsPurchased(productId: string): Promise<boolean> {
  try {
    const r = await accountIsPurchased({ data: { productId } });
    return r.purchased;
  } catch {
    return false;
  }
}

export async function apiListMyOrders(): Promise<MyOrder[]> {
  return accountListOrders();
}

// ===== Admin =====
export async function apiAdminMeta(): Promise<{
  cats: { id: string; name: string }[];
  brands: { id: string; name: string }[];
  groups: { slug: string; label: string }[];
}> {
  return adminMeta();
}

export async function apiAdminListProducts(q: string): Promise<AdminProductRow[]> {
  return adminListProducts({ data: { q } });
}

export async function apiAdminGetProduct(id: string): Promise<any | null> {
  return adminGetProduct({ data: { id } });
}

export async function apiAdminSaveProduct(
  id: string | undefined,
  row: unknown,
): Promise<{ id: string }> {
  return adminSaveProduct({ data: { id, row } });
}

export async function apiAdminDeleteProduct(id: string): Promise<{ archived: boolean }> {
  return adminDeleteProduct({ data: { id } });
}

export async function apiAdminUpload(
  productId: string,
  kind: "image" | "file",
  file: File,
): Promise<void> {
  const fd = new FormData();
  fd.append("productId", productId);
  fd.append("kind", kind);
  fd.append("file", file);
  const res = await fetch("/api/admin-upload", { method: "POST", body: fd });
  if (!res.ok) throw new Error(await res.text());
}

export async function apiAdminListCoupons(): Promise<AdminCoupon[]> {
  return adminListCoupons();
}

export async function apiAdminCreateCoupon(row: unknown): Promise<void> {
  await adminCreateCoupon({ data: { row } });
}

export async function apiAdminToggleCoupon(id: string, isActive: boolean): Promise<void> {
  await adminToggleCoupon({ data: { id, isActive } });
}

export async function apiAdminDeleteCoupon(id: string): Promise<void> {
  await adminDeleteCoupon({ data: { id } });
}

export async function apiAdminListOrders(status: string, q: string): Promise<AdminOrder[]> {
  return adminListOrders({
    data: { status: status as AdminOrder["status"] as never, q },
  });
}

export async function apiAdminListUsers(q: string): Promise<AdminUser[]> {
  return adminListUsers({ data: { q } });
}

export type AdminMessage = {
  id: string;
  name: string;
  email: string | null;
  mobile: string | null;
  subject: string | null;
  message: string;
  is_read: boolean;
  created_at: string;
};

export async function apiAdminListMessages(): Promise<AdminMessage[]> {
  return adminListMessages() as Promise<AdminMessage[]>;
}

export async function apiAdminSetMessageRead(id: string, isRead: boolean): Promise<void> {
  await adminSetMessageRead({ data: { id, isRead } });
}

export async function apiAdminDeleteMessage(id: string): Promise<void> {
  await adminDeleteMessage({ data: { id } });
}

export async function apiAdminGetSettings(): Promise<{
  settings: { key: string; value: any }[];
  faqs: AdminFaq[];
}> {
  return adminGetSettings();
}

export async function apiAdminSaveSetting(
  key: "store" | "about" | "payment" | "smtp",
  value: unknown,
): Promise<void> {
  await adminSaveSetting({ data: { key, value } });
}

export async function apiAdminAddFaq(question: string, answer: string): Promise<void> {
  await adminAddFaq({ data: { question, answer } });
}

export async function apiAdminUpdateFaq(
  id: string,
  question: string,
  answer: string,
): Promise<void> {
  await adminUpdateFaq({ data: { id, question, answer } });
}

export async function apiAdminToggleFaq(id: string, isPublished: boolean): Promise<void> {
  await adminToggleFaq({ data: { id, isPublished } });
}

export async function apiAdminDeleteFaq(id: string): Promise<void> {
  await adminDeleteFaq({ data: { id } });
}
