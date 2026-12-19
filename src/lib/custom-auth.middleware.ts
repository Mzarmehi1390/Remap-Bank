import { createMiddleware } from "@tanstack/react-start";
import { isAdminUser, userFromRequest } from "./custom-auth.server";

// Kept in a non-.server module so client bundles can import the server fn
// modules that use it. The server-fn plugin strips the .server body on the client.
export const requireCustomAuth = createMiddleware({ type: "function" }).server(async ({ next }) => {
  const u = await userFromRequest();
  if (!u) throw new Error("Unauthorized");
  const isAdmin = await isAdminUser(u.id);
  return next({ context: { userId: u.id, isAdmin } });
});
