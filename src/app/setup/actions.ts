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

  const { error } = await supabase.rpc("create_workspace", {
    p_organization_name: parsed.data.organizationName,
    p_farm_name: parsed.data.farmName,
    p_district: parsed.data.district ?? null,
    p_village: parsed.data.village ?? null,
  });
  if (error) redirect("/setup?error=workspace");

  redirect("/?setup=complete");
}
