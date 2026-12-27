"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const setupSchema = z.object({
  organizationName: z.string().trim().min(2).max(160),
  farmName: z.string().trim().min(2).max(120),
  district: z.string().trim().max(100).optional(),
  village: z.string().trim().max(100).optional(),
});

export async function createWorkspace(formData: FormData) {
  const parsed = setupSchema.safeParse({
    organizationName: formData.get("organizationName"),
    farmName: formData.get("farmName"),
    district: formData.get("district") || undefined,
    village: formData.get("village") || undefined,
  });
  if (!parsed.success) redirect("/setup?error=invalid");

  const supabase = await createClient();
  if (!supabase) redirect("/setup?error=not-configured");

  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) redirect("/login");

  const { data: organization, error: organizationError } = await supabase
    .from("organizations")
    .insert({ name: parsed.data.organizationName, created_by: user.id })
    .select("id")
    .single();
  if (organizationError || !organization) redirect("/setup?error=organization");

  const { error: membershipError } = await supabase
    .from("memberships")
    .insert({ organization_id: organization.id, user_id: user.id, role: "owner", is_active: true });
  if (membershipError) redirect("/setup?error=membership");

  const { error: farmError } = await supabase
    .from("farms")
    .insert({
      organization_id: organization.id,
      name: parsed.data.farmName,
      district: parsed.data.district ?? null,
      village: parsed.data.village ?? null,
    });
  if (farmError) redirect("/setup?error=farm");

  redirect("/?setup=complete");
}