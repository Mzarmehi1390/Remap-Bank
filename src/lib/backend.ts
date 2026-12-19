// Client-side switch between the default Supabase backend and the self-owned
// backend (Postgres + local storage + cookie sessions). Set VITE_CUSTOM_BACKEND=true
// at build time together with DATABASE_URL on the server.
export const CUSTOM_BACKEND = import.meta.env["VITE_CUSTOM_BACKEND"] === "true";
