/* eslint-disable @typescript-eslint/no-explicit-any */
import { createFileRoute } from "@tanstack/react-router";
import { isAdminUser, userFromRequest } from "@/lib/custom-auth.server";
import { dbOne, getDb } from "@/lib/db";
import { deleteFile, saveFile } from "@/lib/storage.server";

export const Route = createFileRoute("/api/admin-upload")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const u = await userFromRequest();
        if (!u) return new Response("Unauthorized", { status: 401 });
        if (!(await isAdminUser(u.id))) return new Response("Forbidden", { status: 403 });
        const form = await request.formData();
        const productId = String(form.get("productId") ?? "");
        const kind = String(form.get("kind") ?? "");
        const file = form.get("file");
        if (!/^[0-9a-f-]{36}$/i.test(productId))
          return new Response("Bad request", { status: 400 });
        if (kind !== "image" && kind !== "file")
          return new Response("Bad request", { status: 400 });
        if (!(file instanceof File)) return new Response("No file", { status: 400 });
        const maxBytes = kind === "image" ? 5 * 1024 * 1024 : 50 * 1024 * 1024;
        if (file.size > maxBytes)
          return new Response(kind === "image" ? "Max 5MB" : "Max 50MB", { status: 413 });
        const product = await dbOne<any>(
          "SELECT image_path, file_path FROM products WHERE id = $1",
          [productId],
        );
        if (!product) return new Response("Not found", { status: 404 });
        const buf = Buffer.from(await file.arrayBuffer());
        const sub = kind === "image" ? "product-images" : "product-files";
        const path = await saveFile(
          sub,
          buf,
          file.name || (kind === "image" ? "image.jpg" : "file"),
        );
        try {
          if (kind === "image") {
            if (product.image_path) await deleteFile(product.image_path);
            await getDb().query("UPDATE products SET image_path = $1 WHERE id = $2", [
              path,
              productId,
            ]);
          } else {
            if (product.file_path) await deleteFile(product.file_path);
            await getDb().query(
              "UPDATE products SET file_path = $1, file_name = $2, file_size = $3 WHERE id = $4",
              [path, file.name, file.size, productId],
            );
          }
        } catch (e) {
          await deleteFile(path);
          throw e;
        }
        return Response.json({
          ok: true,
          path,
          fileName: file.name,
          fileSize: file.size,
        });
      },
    },
  },
});
