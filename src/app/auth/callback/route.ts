import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const tokenHash = request.nextUrl.searchParams.get("token_hash");
  const type = request.nextUrl.searchParams.get("type");
  const next = request.nextUrl.searchParams.get("next");
  const destination = next === "/set-password" ? "/set-password" : next === "/account" ? "/account" : "/";

  if (!tokenHash || (type !== "email" && type !== "invite")) {
    return NextResponse.redirect(new URL("/login?error=callback", request.url));
  }

  const supabase = await createClient();
  if (!supabase) return NextResponse.redirect(new URL("/login?error=not-configured", request.url));

  const { error } = await supabase.auth.verifyOtp({
    token_hash: tokenHash,
    type,
  });
  if (error) return NextResponse.redirect(new URL("/login?error=callback", request.url));

  return NextResponse.redirect(new URL(destination, request.url));
}
