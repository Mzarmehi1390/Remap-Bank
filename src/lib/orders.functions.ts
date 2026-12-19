import * as ordersSupabase from "./orders.supabase";
import * as ordersCustom from "./orders.custom";

import { CUSTOM_BACKEND } from "./backend";

// Same build-time flag as the rest of the custom backend so client and server agree.
const useCustom = CUSTOM_BACKEND;

export const quoteCart = useCustom ? ordersCustom.quoteCart : ordersSupabase.quoteCart;
export const createOrder = useCustom ? ordersCustom.createOrder : ordersSupabase.createOrder;
export const startPayment = useCustom ? ordersCustom.startPayment : ordersSupabase.startPayment;
export const verifyPayment = useCustom ? ordersCustom.verifyPayment : ordersSupabase.verifyPayment;
export const getDownloadUrl = useCustom
  ? ordersCustom.getDownloadUrl
  : ordersSupabase.getDownloadUrl;
export const adminUpdateOrder = useCustom
  ? ordersCustom.adminUpdateOrder
  : ordersSupabase.adminUpdateOrder;
export const adminSetUserRole = useCustom
  ? ordersCustom.adminSetUserRole
  : ordersSupabase.adminSetUserRole;
export const adminSetUserActive = useCustom
  ? ordersCustom.adminSetUserActive
  : ordersSupabase.adminSetUserActive;
export const adminGetStats = useCustom ? ordersCustom.adminGetStats : ordersSupabase.adminGetStats;
export const adminDeleteProductFile = useCustom
  ? ordersCustom.adminDeleteProductFile
  : ordersSupabase.adminDeleteProductFile;
export const adminSignImage = useCustom
  ? ordersCustom.adminSignImage
  : ordersSupabase.adminSignImage;
