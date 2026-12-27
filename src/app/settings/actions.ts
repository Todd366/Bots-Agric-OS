"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { getWorkspaceContext } from "@/lib/workspace";

const farmSchema = z.object({
  name: z.string().trim().min(2).max(120),
  district: z.string().trim().max(100),
  village: z.string().trim().max(100),
  locationNotes: z.string().trim().max(500),
});

function readFarm(formData: FormData) {
  return {
    name: formData.get("name"),
    district: formData.get("district") ?? "",
    village: formData.get("village") ?? "",
    locationNotes: formData.get("locationNotes") ?? "",
  };
}

export async function createFarm(formData: FormData) {
  const parsed = farmSchema.safeParse(readFarm(formData));
  if (!parsed.success) redirect("/settings?error=invalid");

  const workspace = await getWorkspaceContext();
  if (!workspace) redirect("/setup?error=not-configured");
  if (!["owner", "admin", "farm_manager"].includes(workspace.membership.role)) redirect("/settings?error=permission");

  const { error } = await workspace.supabase.from("farms").insert({
    organization_id: workspace.organization.id,
    name: parsed.data.name,
    district: parsed.data.district || null,
    village: parsed.data.village || null,
    location_notes: parsed.data.locationNotes || null,
  });
  if (error) redirect(error.code === "23505" ? "/settings?error=duplicate" : "/settings?error=create");
  redirect("/settings?created=1");
}

export async function updateFarm(formData: FormData) {
  const parsed = farmSchema.extend({ farmId: z.uuid() }).safeParse({
    ...readFarm(formData),
    farmId: formData.get("farmId"),
  });
  if (!parsed.success) redirect("/settings?error=invalid");

  const workspace = await getWorkspaceContext();
  if (!workspace) redirect("/setup?error=not-configured");
  if (!["owner", "admin", "farm_manager"].includes(workspace.membership.role)) redirect("/settings?error=permission");

  const { data, error } = await workspace.supabase.from("farms")
    .update({
      name: parsed.data.name,
      district: parsed.data.district || null,
      village: parsed.data.village || null,
      location_notes: parsed.data.locationNotes || null,
    })
    .eq("id", parsed.data.farmId)
    .eq("organization_id", workspace.organization.id)
    .select("id")
    .maybeSingle();

  if (error) redirect(error.code === "23505" ? "/settings?error=duplicate" : "/settings?error=update");
  if (!data) redirect("/settings?error=not-found");
  redirect("/settings?updated=1");
}
