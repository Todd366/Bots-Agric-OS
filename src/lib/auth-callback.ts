import "server-only";
import { getSiteOrigin } from "@/lib/env";

export function authCallbackUrl(nextPath: "/account" | "/set-password"): string | null {
  const origin = getSiteOrigin();
  if (!origin) return null;
  const callback = new URL("/auth/callback", origin);
  callback.searchParams.set("next", nextPath);
  return callback.toString();
}
