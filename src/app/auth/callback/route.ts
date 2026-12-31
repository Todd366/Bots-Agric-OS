import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getSiteOrigin } from "@/lib/env";

function redirectTo(request: NextRequest, destination: string) {
  // In production, never trust an invalid configured origin (including localhost).
  // Fall back to the origin that actually received the callback request.
  const origin = process.env.NODE_ENV === "production"
    ? getSiteOrigin() ?? request.nextUrl.origin
    : process.env.NEXT_PUBLIC_SITE_URL ?? request.nextUrl.origin;
  const response = NextResponse.redirect(new URL(destination, origin));
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}

export async function GET(request: NextRequest) {
  const tokenHash = request.nextUrl.searchParams.get("token_hash");
  const type = request.nextUrl.searchParams.get("type");
  const next = request.nextUrl.searchParams.get("next");
  const destination = next === "/set-password" ? "/set-password" : next === "/account" ? "/account" : "/";

  if (!tokenHash || (type !== "email" && type !== "invite" && type !== "recovery")) {
    return redirectTo(request, "/login?error=callback");
  }

  const supabase = await createClient();
  if (!supabase) return redirectTo(request, "/login?error=not-configured");

  const { error } = await supabase.auth.verifyOtp({
    token_hash: tokenHash,
    type,
  });
  if (error) return redirectTo(request, "/login?error=callback");

  return redirectTo(request, destination);
}
