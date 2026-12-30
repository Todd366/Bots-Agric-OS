"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { authCallbackUrl } from "@/lib/auth-callback";

export async function requestReset(formData: FormData) {
  const email = z.string().trim().email().max(254).safeParse(formData.get("email"));
  const supabase = await createClient();
  const redirectTo = authCallbackUrl("/set-password");
  if (!supabase || !redirectTo) redirect("/login?error=not-configured");
  // Same response whether or not the account exists.
  if (email.success) await supabase.auth.resetPasswordForEmail(email.data, { redirectTo });
  redirect("/forgot-password?sent=1");
}
