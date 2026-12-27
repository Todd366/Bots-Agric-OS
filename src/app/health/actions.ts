"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { getWorkspaceContext } from "@/lib/workspace";

const schema = z.object({
  animalId: z.uuid(),
  recordType: z.enum(["vaccination", "treatment", "checkup", "illness", "injury", "other"]),
  treatmentName: z.string().trim().max(160).optional(),
  medicine: z.string().trim().max(160).optional(),
  dosage: z.string().trim().max(120).optional(),
  administeredOn: z.iso.date(),
  nextDueOn: z.preprocess((value) => value === "" || value === null ? undefined : value, z.iso.date().optional()),
  veterinarian: z.string().trim().max(160).optional(),
  notes: z.string().trim().max(2000).optional(),
});

function botswanaMidnight(date: string) {
  return new Date(date + "T00:00:00+02:00").toISOString();
}

export async function recordHealthEvent(formData: FormData) {
  const parsed = schema.safeParse({
    animalId: formData.get("animalId"),
    recordType: formData.get("recordType"),
    treatmentName: formData.get("treatmentName") || undefined,
    medicine: formData.get("medicine") || undefined,
    dosage: formData.get("dosage") || undefined,
    administeredOn: formData.get("administeredOn"),
    nextDueOn: formData.get("nextDueOn"),
    veterinarian: formData.get("veterinarian") || undefined,
    notes: formData.get("notes") || undefined,
  });
  if (!parsed.success) redirect("/health?error=invalid");

  const workspace = await getWorkspaceContext();
  if (!workspace) redirect("/setup?error=not-configured");
  if (!["owner", "admin", "farm_manager", "veterinarian"].includes(workspace.membership.role)) {
    redirect("/health?error=permission");
  }

  const { data: animal } = await workspace.supabase
    .from("animals")
    .select("id")
    .eq("id", parsed.data.animalId)
    .eq("organization_id", workspace.organization.id)
    .maybeSingle();
  if (!animal) redirect("/health?error=animal");

  const { error } = await workspace.supabase.from("health_records").insert({
    organization_id: workspace.organization.id,
    animal_id: parsed.data.animalId,
    record_type: parsed.data.recordType,
    treatment_name: parsed.data.treatmentName ?? null,
    medicine: parsed.data.medicine ?? null,
    dosage: parsed.data.dosage ?? null,
    administered_at: botswanaMidnight(parsed.data.administeredOn),
    next_due_at: parsed.data.nextDueOn ? botswanaMidnight(parsed.data.nextDueOn) : null,
    administered_by: workspace.user.id,
    veterinarian: parsed.data.veterinarian ?? null,
    notes: parsed.data.notes ?? null,
  });

  if (error) redirect("/health?error=save");
  redirect("/health?created=1");
}
