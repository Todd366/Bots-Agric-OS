"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { authCallbackUrl } from "@/lib/auth-callback";

const schema = z.object({
  displayName: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(254),
  password: z.string().min(8).max(128),
});

export async function signUp(formData: FormData) {
  const parsed = schema.safeParse({
    displayName: formData.get("displayName"),
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) redirect("/signup?error=invalid");

  const supabase = await createClient();
  if (!supabase) redirect("/signup?error=not-configured");

  const emailRedirectTo = authCallbackUrl("/account");
  if (!emailRedirectTo) redirect("/signup?error=callback-not-configured");

  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: { data: { full_name: parsed.data.displayName }, emailRedirectTo },
  });
  if (error) redirect("/signup?error=signup");
  if (data.session) redirect("/account?created=1");
  redirect("/signup?check-email=1");
}
