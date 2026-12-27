import "server-only";

export function authCallbackUrl(nextPath: "/account" | "/set-password"): string | null {
  const configured = process.env.NEXT_PUBLIC_SITE_URL;
  const origin = configured ?? (process.env.NODE_ENV === "development" ? "http://localhost:3000" : null);
  if (!origin) return null;

  try {
    const base = new URL(origin);
    const localHttp = base.protocol === "http:" && ["localhost", "127.0.0.1"].includes(base.hostname);
    if (base.protocol !== "https:" && !localHttp) return null;
    const callback = new URL("/auth/callback", base);
    callback.searchParams.set("next", nextPath);
    return callback.toString();
  } catch {
    return null;
  }
}
