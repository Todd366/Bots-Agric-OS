"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { getWorkspaceContext } from "@/lib/workspace";

const optionalDate = z.preprocess((value) => value === "" || value === null ? undefined : value, z.iso.date().optional());
const createSchema = z.object({
  farmId: z.uuid(),
  femaleAnimalId: z.uuid(),
  maleAnimalId: z.preprocess((value) => value === "" || value === null ? undefined : value, z.uuid().optional()),
  breedingDate: z.iso.date(),
  expectedCheckDate: optionalDate,
  expectedBirthDate: optionalDate,
  notes: z.string().trim().max(2000).optional(),
});
const outcomeSchema = z.object({
  recordId: z.uuid(),
  outcome: z.enum(["pending", "confirmed_pregnant", "not_pregnant", "birth", "unsuccessful", "unknown"]),
  checkedAt: optionalDate,
  notes: z.string().trim().max(2000).optional(),
});

export async function recordBreeding(formData: FormData) {
  const parsed = createSchema.safeParse({
    farmId: formData.get("farmId"),
    femaleAnimalId: formData.get("femaleAnimalId"),
    maleAnimalId: formData.get("maleAnimalId"),
    breedingDate: formData.get("breedingDate"),
    expectedCheckDate: formData.get("expectedCheckDate"),
    expectedBirthDate: formData.get("expectedBirthDate"),
    notes: formData.get("notes") || undefined,
  });
  if (!parsed.success) redirect("/breeding?error=invalid");

  const workspace = await getWorkspaceContext();
  if (!workspace) redirect("/setup?error=not-configured");
  if (!["owner", "admin", "farm_manager", "worker"].includes(workspace.membership.role)) {
    redirect("/breeding?error=permission");
  }
  if (!workspace.farms.some((farm) => farm.id === parsed.data.farmId)) redirect("/breeding?error=farm");

  const { data: female } = await workspace.supabase.from("animals").select("id, sex").eq("id", parsed.data.femaleAnimalId).eq("organization_id", workspace.organization.id).maybeSingle();
  if (!female || female.sex !== "female") redirect("/breeding?error=female");
  if (parsed.data.maleAnimalId) {
    const { data: male } = await workspace.supabase.from("animals").select("id, sex").eq("id", parsed.data.maleAnimalId).eq("organization_id", workspace.organization.id).maybeSingle();
    if (!male || male.sex !== "male") redirect("/breeding?error=male");
  }

  const { error } = await workspace.supabase.rpc("record_breeding", {
    p_organization_id: workspace.organization.id,
    p_farm_id: parsed.data.farmId,
    p_female_animal_id: parsed.data.femaleAnimalId,
    p_male_animal_id: parsed.data.maleAnimalId ?? null,
    p_breeding_date: parsed.data.breedingDate,
    p_expected_check_date: parsed.data.expectedCheckDate ?? null,
    p_expected_birth_date: parsed.data.expectedBirthDate ?? null,
    p_notes: parsed.data.notes ?? null,
  });
  if (error) redirect("/breeding?error=save");
  redirect("/breeding?created=1");
}

export async function updateBreedingOutcome(formData: FormData) {
  const parsed = outcomeSchema.safeParse({
    recordId: formData.get("recordId"),
    outcome: formData.get("outcome"),
    checkedAt: formData.get("checkedAt"),
    notes: formData.get("notes") || undefined,
  });
  if (!parsed.success) redirect("/breeding?error=invalid");

  const workspace = await getWorkspaceContext();
  if (!workspace) redirect("/setup?error=not-configured");
  if (!["owner", "admin", "farm_manager", "worker"].includes(workspace.membership.role)) {
    redirect("/breeding?error=permission");
  }

  const { error } = await workspace.supabase.rpc("update_breeding_outcome", {
    p_organization_id: workspace.organization.id,
    p_record_id: parsed.data.recordId,
    p_outcome: parsed.data.outcome,
    p_checked_at: parsed.data.checkedAt ?? null,
    p_notes: parsed.data.notes ?? null,
  });
  if (error) redirect("/breeding?error=outcome");
  redirect("/breeding?updated=1");
}
