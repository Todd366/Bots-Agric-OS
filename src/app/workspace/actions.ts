"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const organizationSchema = z.string().uuid();

export async function switchWorkspace(formData: FormData) {
  const parsed = organizationSchema.safeParse(formData.get("organizationId"));
  if (!parsed.success) redirect("/");

  const supabase = await createClient();
  if (!supabase) redirect("/setup");

  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) redirect("/login");

  const { data: membership, error } = await supabase
    .from("memberships")
    .select("organization_id")
    .eq("organization_id", parsed.data)
    .eq("user_id", user.id)
    .eq("is_active", true)
    .maybeSingle();

  if (error || !membership) redirect("/");

  const cookieStore = await cookies();
  cookieStore.set("active_organization_id", membership.organization_id, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 180,
  });

  redirect("/");
}
