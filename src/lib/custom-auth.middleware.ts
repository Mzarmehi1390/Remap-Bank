import { createMiddleware } from "@tanstack/react-start";
import { cmsRoleFromRoles, getUserRoles, isAdminUser, userFromRequest } from "./custom-auth.server";

// Kept in a non-.server module so client bundles can import the server fn
// modules that use it. The server-fn plugin strips the .server body on the client.
export const requireCustomAuth = createMiddleware({ type: "function" }).server(async ({ next }) => {
  const u = await userFromRequest();
  if (!u) throw new Error("Unauthorized");
  const isAdmin = await isAdminUser(u.id);
  const roles = await getUserRoles(u.id);
  const cmsRole = cmsRoleFromRoles(roles);
  return next({ context: { userId: u.id, isAdmin, roles, cmsRole } });
});
