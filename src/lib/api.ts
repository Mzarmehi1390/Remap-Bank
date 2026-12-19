/* eslint-disable @typescript-eslint/no-explicit-any */
import { CUSTOM_BACKEND } from "./backend";
import { supabase } from "@/integrations/supabase/client";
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
} | null> {
  if (CUSTOM_BACKEND) {
    const r = await customMe();
    return r.user
      ? { id: r.user.id, email: r.user.email, isAdmin: r.roles.includes("admin") }
      : null;
  }
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  const { data: role } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", data.user.id)
    .eq("role", "admin")
    .maybeSingle();
  return { id: data.user.id, email: data.user.email ?? null, isAdmin: !!role };
}

export async function apiSignIn(email: string, password: string): Promise<void> {
  if (CUSTOM_BACKEND) {
    try {
      await customSignIn({ data: { email, password } });
    } catch (e) {
      throw new Error(errMessage(e));
    }
    return;
  }
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw new Error(error.message);
}

export async function apiSignUp(
  fullName: string,
  email: string,
  password: string,
): Promise<{ needsEmailConfirm: boolean }> {
  if (CUSTOM_BACKEND) {
    try {
      await customSignUp({ data: { fullName, email, password } });
    } catch (e) {
      throw new Error(errMessage(e));
    }
    return { needsEmailConfirm: false };
  }
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: `${window.location.origin}/account`,
      data: { full_name: fullName },
    },
  });
  if (error) throw new Error(error.message);
  return { needsEmailConfirm: !data.session };
}

export async function apiSignOut(): Promise<void> {
  if (CUSTOM_BACKEND) {
    await customSignOut();
    return;
  }
  await supabase.auth.signOut();
}

export async function apiGetProfile(userId: string): Promise<Profile | null> {
  if (CUSTOM_BACKEND) {
    try {
      const p = await customGetProfile();
      return p ?? null;
    } catch {
      return null;
    }
  }
  const { data } = await supabase
    .from("profiles")
    .select("id, email, full_name, mobile, is_active")
    .eq("id", userId)
    .maybeSingle();
  return (data as Profile | null) ?? null;
}

export async function apiUpdateProfile(
  userId: string,
  input: { fullName: string; mobile: string | null },
): Promise<void> {
  if (CUSTOM_BACKEND) {
    await customUpdateProfile({ data: input });
    return;
  }
  const { error } = await supabase
    .from("profiles")
    .update({ full_name: input.fullName, mobile: input.mobile })
    .eq("id", userId);
  if (error) throw new Error("ذخیره ناموفق بود");
}

export async function apiChangePassword(
  userId: string,
  email: string | null,
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  if (CUSTOM_BACKEND) {
    try {
      await customChangePassword({
        data: { currentPassword, newPassword },
      });
    } catch (e) {
      throw new Error(errMessage(e));
    }
    return;
  }
  if (!email) throw new Error("ایمیل حساب کاربری یافت نشد");
  const { error: reauthError } = await supabase.auth.signInWithPassword({
    email,
    password: currentPassword,
  });
  if (reauthError) throw new Error("رمز فعلی اشتباه است");
  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) throw new Error("تغییر رمز ناموفق بود");
  void userId;
}

export async function apiRequestPasswordReset(email: string): Promise<{ mailConfigured: boolean }> {
  if (CUSTOM_BACKEND) {
    try {
      const r = await customRequestPasswordReset({ data: { email } });
      return { mailConfigured: r.mailConfigured };
    } catch (e) {
      throw new Error(errMessage(e));
    }
  }
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${window.location.origin}/reset-password`,
  });
  if (error) throw new Error(error.message);
  return { mailConfigured: true };
}

export async function apiResetPassword(token: string, newPassword: string): Promise<void> {
  if (CUSTOM_BACKEND) {
    try {
      await customResetPassword({ data: { token, newPassword } });
    } catch (e) {
      throw new Error(errMessage(e));
    }
    return;
  }
  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) throw new Error("تغییر رمز ناموفق بود. ممکن است لینک بازیابی منقضی شده باشد.");
}

// Internal product file paths are not readable by clients. Admins fetch them by RPC.
async function adminProductFilePaths(): Promise<Map<string, string | null>> {
  const { data } = await (supabase as any).rpc("admin_product_file_paths");
  const map = new Map<string, string | null>();
  for (const row of (data ?? []) as { id: string; file_path: string | null }[]) {
    map.set(row.id, row.file_path);
  }
  return map;
}

// ===== Account cart / wishlist / orders =====
export async function apiAccountCart(): Promise<{
  cart: { productId: string; quantity: number }[];
  wishlist: string[];
}> {
  if (CUSTOM_BACKEND) {
    try {
      return await accountGetCart();
    } catch (e) {
      console.error(e);
      return { cart: [], wishlist: [] };
    }
  }
  const uid = (await supabase.auth.getUser()).data.user?.id;
  if (!uid) return { cart: [], wishlist: [] };
  const [{ data: cart }, { data: wl }] = await Promise.all([
    supabase.from("cart_items").select("product_id, quantity").eq("user_id", uid),
    supabase.from("wishlist_items").select("product_id").eq("user_id", uid),
  ]);
  return {
    cart: (cart ?? []).map((c) => ({ productId: c.product_id, quantity: c.quantity })),
    wishlist: (wl ?? []).map((w) => w.product_id),
  };
}

export async function apiMergeCart(
  items: { productId: string; quantity: number }[],
): Promise<void> {
  if (!items.length) return;
  if (CUSTOM_BACKEND) {
    await accountMergeCart({ data: { items } });
    return;
  }
  const uid = (await supabase.auth.getUser()).data.user?.id;
  if (!uid) return;
  await supabase.from("cart_items").upsert(
    items.map((l) => ({ user_id: uid, product_id: l.productId, quantity: l.quantity })),
    { onConflict: "user_id,product_id" },
  );
}

export async function apiSetCartItem(productId: string, quantity: number): Promise<void> {
  if (CUSTOM_BACKEND) {
    await accountSetCartItem({ data: { productId, quantity } });
    return;
  }
  const uid = (await supabase.auth.getUser()).data.user?.id;
  if (!uid) return;
  if (quantity <= 0)
    await supabase.from("cart_items").delete().eq("user_id", uid).eq("product_id", productId);
  else
    await supabase
      .from("cart_items")
      .upsert(
        { user_id: uid, product_id: productId, quantity },
        { onConflict: "user_id,product_id" },
      );
}

export async function apiRemoveCartItem(productId: string): Promise<void> {
  if (CUSTOM_BACKEND) {
    await accountRemoveCartItem({ data: { productId } });
    return;
  }
  const uid = (await supabase.auth.getUser()).data.user?.id;
  if (!uid) return;
  await supabase.from("cart_items").delete().eq("user_id", uid).eq("product_id", productId);
}

export async function apiPruneCart(keepIds: string[]): Promise<void> {
  if (CUSTOM_BACKEND) {
    await accountPruneCart({ data: { keepIds } });
    return;
  }
  const uid = (await supabase.auth.getUser()).data.user?.id;
  if (!uid) return;
  const list = keepIds.map((v) => `"${v}"`).join(",");
  await supabase
    .from("cart_items")
    .delete()
    .eq("user_id", uid)
    .not("product_id", "in", `(${list})`);
}

export async function apiClearCart(): Promise<void> {
  if (CUSTOM_BACKEND) {
    await accountClearCart();
    return;
  }
  const uid = (await supabase.auth.getUser()).data.user?.id;
  if (!uid) return;
  await supabase.from("cart_items").delete().eq("user_id", uid);
}

export async function apiAddWishlist(productId: string): Promise<void> {
  if (CUSTOM_BACKEND) {
    await accountAddWishlist({ data: { productId } });
    return;
  }
  const uid = (await supabase.auth.getUser()).data.user?.id;
  if (!uid) return;
  const { error } = await supabase
    .from("wishlist_items")
    .insert({ user_id: uid, product_id: productId });
  if (error) throw new Error(error.message);
}

export async function apiRemoveWishlist(productId: string): Promise<void> {
  if (CUSTOM_BACKEND) {
    await accountRemoveWishlist({ data: { productId } });
    return;
  }
  const uid = (await supabase.auth.getUser()).data.user?.id;
  if (!uid) return;
  const { error } = await supabase
    .from("wishlist_items")
    .delete()
    .eq("user_id", uid)
    .eq("product_id", productId);
  if (error) throw new Error(error.message);
}

export async function apiIsPurchased(productId: string): Promise<boolean> {
  if (CUSTOM_BACKEND) {
    try {
      const r = await accountIsPurchased({ data: { productId } });
      return r.purchased;
    } catch {
      return false;
    }
  }
  const uid = (await supabase.auth.getUser()).data.user?.id;
  if (!uid) return false;
  const { data: rows } = await supabase
    .from("order_items")
    .select("id, orders!inner(status, user_id)")
    .eq("product_id", productId)
    .eq("orders.user_id", uid)
    .filter("orders.status", "eq", "paid")
    .limit(1);
  return (rows?.length ?? 0) > 0;
}

export async function apiListMyOrders(): Promise<MyOrder[]> {
  if (CUSTOM_BACKEND) return accountListOrders();
  const { data, error } = await supabase
    .from("orders")
    .select(
      "id, order_number, status, total, discount, created_at, items:order_items(id, title, unit_price, download_count, download_limit, download_expires_at)",
    )
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as MyOrder[];
}

// ===== Admin =====
export async function apiAdminMeta(): Promise<{
  cats: { id: string; name: string }[];
  brands: { id: string; name: string }[];
  groups: { slug: string; label: string }[];
}> {
  if (CUSTOM_BACKEND) return adminMeta();
  const [c, b, g] = await Promise.all([
    supabase.from("categories").select("id,name").order("sort_order"),
    supabase.from("brands").select("id,name").order("sort_order"),
    supabase.from("product_groups").select("slug,label").order("sort_order"),
  ]);
  return { cats: c.data ?? [], brands: b.data ?? [], groups: g.data ?? [] };
}

export async function apiAdminListProducts(q: string): Promise<AdminProductRow[]> {
  if (CUSTOM_BACKEND) return adminListProducts({ data: { q } });
  let r = supabase
    .from("products_public")
    .select("id,title,slug,price,status,stock,sold_count,is_featured")
    .order("created_at", { ascending: false })
    .limit(200);
  const safe = q
    .trim()
    .replace(/[%_,()*\\]/g, " ")
    .trim();
  if (safe) r = r.ilike("title", `%${safe}%`);
  const [{ data, error }, paths] = await Promise.all([r, adminProductFilePaths()]);
  if (error) throw error;
  return (data ?? []).map((p) => ({
    ...p,
    file_path: p.id ? (paths.get(p.id) ?? null) : null,
  })) as AdminProductRow[];
}

export async function apiAdminGetProduct(id: string): Promise<any | null> {
  if (CUSTOM_BACKEND) return adminGetProduct({ data: { id } });
  const { data, error } = await supabase
    .from("products_public")
    .select(
      "id,title,slug,description,category_id,brand_id,model,vehicle,group_slugs,price,compare_at_price,stock,status,is_featured,image_path,file_name,file_size,download_limit,download_days",
    )
    .eq("id", id)
    .single();
  if (error) return null;
  const paths = await adminProductFilePaths();
  return { ...data, file_path: paths.get(id) ?? null };
}

export async function apiAdminSaveProduct(
  id: string | undefined,
  row: unknown,
): Promise<{ id: string }> {
  if (CUSTOM_BACKEND) return adminSaveProduct({ data: { id, row } });
  if (id) {
    const { error } = await supabase
      .from("products")
      .update(row as never)
      .eq("id", id);
    if (error) throw Object.assign(new Error(error.message), { code: error.code });
    return { id };
  }
  const { data, error } = await supabase
    .from("products")
    .insert(row as never)
    .select("id")
    .single();
  if (error) throw Object.assign(new Error(error.message), { code: error.code });
  return { id: data.id };
}

export async function apiAdminDeleteProduct(id: string): Promise<{ archived: boolean }> {
  if (CUSTOM_BACKEND) return adminDeleteProduct({ data: { id } });
  const { error } = await supabase.from("products").delete().eq("id", id);
  if (error) {
    await supabase.from("products").update({ status: "archived" }).eq("id", id);
    return { archived: true };
  }
  return { archived: false };
}

// Uploads: custom backend uses the multipart route; Supabase uses storage buckets.
export async function apiAdminUpload(
  productId: string,
  kind: "image" | "file",
  file: File,
): Promise<void> {
  if (CUSTOM_BACKEND) {
    const fd = new FormData();
    fd.append("productId", productId);
    fd.append("kind", kind);
    fd.append("file", file);
    const res = await fetch("/api/admin-upload", { method: "POST", body: fd });
    if (!res.ok) throw new Error(await res.text());
    return;
  }
  if (kind === "image") {
    const path = `${productId}/${Date.now()}.${file.name.split(".").pop()?.toLowerCase() || "jpg"}`;
    const { error } = await supabase.storage
      .from("product-images")
      .upload(path, file, { upsert: true, contentType: file.type });
    if (error) throw error;
    const { data: row } = await supabase
      .from("products")
      .select("image_path")
      .eq("id", productId)
      .maybeSingle();
    if (row?.image_path) await supabase.storage.from("product-images").remove([row.image_path]);
    const { error: e2 } = await supabase
      .from("products")
      .update({ image_path: path })
      .eq("id", productId);
    if (e2) throw e2;
  } else {
    const safe = file.name.replace(/[^\w.-]/g, "_");
    const path = `${productId}/${Date.now()}-${safe}`;
    const { error } = await supabase.storage
      .from("product-files")
      .upload(path, file, { upsert: true });
    if (error) throw error;
    const oldPaths = await adminProductFilePaths();
    const oldPath = oldPaths.get(productId);
    if (oldPath) await supabase.storage.from("product-files").remove([oldPath]);
    const { error: e2 } = await supabase
      .from("products")
      .update({ file_path: path, file_name: file.name, file_size: file.size })
      .eq("id", productId);
    if (e2) throw e2;
  }
}

export async function apiAdminListCoupons(): Promise<AdminCoupon[]> {
  if (CUSTOM_BACKEND) return adminListCoupons();
  const { data, error } = await supabase
    .from("coupons")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as AdminCoupon[];
}

export async function apiAdminCreateCoupon(row: unknown): Promise<void> {
  if (CUSTOM_BACKEND) {
    await adminCreateCoupon({ data: { row } });
    return;
  }
  const { error } = await supabase.from("coupons").insert(row as never);
  if (error) {
    if (error.code === "23505") throw new Error("این کد قبلاً وجود دارد");
    throw new Error("ثبت ناموفق بود");
  }
}

export async function apiAdminToggleCoupon(id: string, isActive: boolean): Promise<void> {
  if (CUSTOM_BACKEND) {
    await adminToggleCoupon({ data: { id, isActive } });
    return;
  }
  await supabase.from("coupons").update({ is_active: isActive }).eq("id", id);
}

export async function apiAdminDeleteCoupon(id: string): Promise<void> {
  if (CUSTOM_BACKEND) {
    await adminDeleteCoupon({ data: { id } });
    return;
  }
  const { error } = await supabase.from("coupons").delete().eq("id", id);
  if (error) throw new Error("کدی که در سفارش استفاده شده قابل حذف نیست؛ غیرفعالش کنید.");
}

export async function apiAdminListOrders(status: string, q: string): Promise<AdminOrder[]> {
  if (CUSTOM_BACKEND)
    return adminListOrders({
      data: { status: status as AdminOrder["status"] as never, q },
    });
  let query = supabase
    .from("orders")
    .select(
      "id, order_number, status, total, discount, coupon_code, customer_name, customer_mobile, customer_email, created_at, admin_note, items:order_items(id, title, unit_price, download_count, download_limit)",
    )
    .order("created_at", { ascending: false })
    .limit(100);
  if (status !== "all") query = query.eq("status", status as never);
  const s = q.trim();
  const safe = s.replace(/[%_,()*\\]/g, " ").trim();
  if (safe)
    query = /^\d+$/.test(safe)
      ? query.eq("order_number", Number(safe))
      : query.or(`customer_name.ilike.%${safe}%,customer_mobile.ilike.%${safe}%`);
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []) as unknown as AdminOrder[];
}

export async function apiAdminListUsers(q: string): Promise<AdminUser[]> {
  if (CUSTOM_BACKEND) return adminListUsers({ data: { q } });
  let query = supabase
    .from("profiles")
    .select("id, email, full_name, mobile, is_active, created_at")
    .order("created_at", { ascending: false })
    .limit(200);
  const safe = q
    .trim()
    .replace(/[%_,()*\\]/g, " ")
    .trim();
  if (safe)
    query = query.or(`email.ilike.%${safe}%,full_name.ilike.%${safe}%,mobile.ilike.%${safe}%`);
  const [p, r] = await Promise.all([
    query,
    supabase.from("user_roles").select("user_id").eq("role", "admin"),
  ]);
  if (p.error) throw p.error;
  const admins = new Set((r.data ?? []).map((x) => x.user_id));
  return (p.data ?? []).map((u) => ({ ...u, isAdmin: admins.has(u.id) })) as AdminUser[];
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
  if (CUSTOM_BACKEND) return adminListMessages() as Promise<AdminMessage[]>;
  const { data, error } = await supabase
    .from("contact_messages")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) throw error;
  return (data ?? []) as AdminMessage[];
}

export async function apiAdminSetMessageRead(id: string, isRead: boolean): Promise<void> {
  if (CUSTOM_BACKEND) {
    await adminSetMessageRead({ data: { id, isRead } });
    return;
  }
  const { error } = await supabase
    .from("contact_messages")
    .update({ is_read: isRead })
    .eq("id", id);
  if (error) throw new Error("ناموفق");
}

export async function apiAdminDeleteMessage(id: string): Promise<void> {
  if (CUSTOM_BACKEND) {
    await adminDeleteMessage({ data: { id } });
    return;
  }
  const { error } = await supabase.from("contact_messages").delete().eq("id", id);
  if (error) throw new Error("ناموفق");
}

export async function apiAdminGetSettings(): Promise<{
  settings: { key: string; value: any }[];
  faqs: AdminFaq[];
}> {
  if (CUSTOM_BACKEND) return adminGetSettings();
  const [s, f] = await Promise.all([
    supabase.from("site_settings").select("key,value").in("key", ["store", "about", "payment"]),
    supabase
      .from("faqs")
      .select("id,question,answer,sort_order,is_published")
      .order("sort_order")
      .order("created_at"),
  ]);
  if (s.error) throw s.error;
  if (f.error) throw f.error;
  return { settings: s.data ?? [], faqs: (f.data ?? []) as AdminFaq[] };
}

export async function apiAdminSaveSetting(
  key: "store" | "about" | "payment",
  value: unknown,
): Promise<void> {
  if (CUSTOM_BACKEND) {
    await adminSaveSetting({ data: { key, value } });
    return;
  }
  const { error } = await supabase
    .from("site_settings")
    .upsert(
      { key, value: value as never, updated_at: new Date().toISOString() },
      { onConflict: "key" },
    );
  if (error) throw new Error("ذخیره تنظیمات ناموفق بود");
}

export async function apiAdminAddFaq(question: string, answer: string): Promise<void> {
  if (CUSTOM_BACKEND) {
    await adminAddFaq({ data: { question, answer } });
    return;
  }
  const { data: max } = await supabase
    .from("faqs")
    .select("sort_order")
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();
  const { error } = await supabase
    .from("faqs")
    .insert({ question, answer, sort_order: (max?.sort_order ?? 0) + 1, is_published: true });
  if (error) throw new Error("ثبت سوال ناموفق بود");
}

export async function apiAdminUpdateFaq(
  id: string,
  question: string,
  answer: string,
): Promise<void> {
  if (CUSTOM_BACKEND) {
    await adminUpdateFaq({ data: { id, question, answer } });
    return;
  }
  const { error } = await supabase.from("faqs").update({ question, answer }).eq("id", id);
  if (error) throw new Error("ذخیره ناموفق بود");
}

export async function apiAdminToggleFaq(id: string, isPublished: boolean): Promise<void> {
  if (CUSTOM_BACKEND) {
    await adminToggleFaq({ data: { id, isPublished } });
    return;
  }
  const { error } = await supabase.from("faqs").update({ is_published: isPublished }).eq("id", id);
  if (error) throw new Error("تغییر وضعیت ناموفق بود");
}

export async function apiAdminDeleteFaq(id: string): Promise<void> {
  if (CUSTOM_BACKEND) {
    await adminDeleteFaq({ data: { id } });
    return;
  }
  const { error } = await supabase.from("faqs").delete().eq("id", id);
  if (error) throw new Error("حذف ناموفق بود");
}
