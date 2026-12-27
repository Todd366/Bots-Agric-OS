"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { getWorkspaceContext } from "@/lib/workspace";

const schema = z.object({
  animalId: z.uuid(),
  measuredAt: z.iso.date(),
  weightKg: z.preprocess((value) => Number(value), z.number().finite().positive().max(100000)),
  bodyConditionScore: z.preprocess((value) => value === "" || value === null ? undefined : Number(value), z.number().min(1).max(5).multipleOf(0.5).optional()),
  notes: z.string().trim().max(2000).optional(),
});

export async function recordWeight(formData: FormData) {
  const parsed = schema.safeParse({
    animalId: formData.get("animalId"),
    measuredAt: formData.get("measuredAt"),
    weightKg: formData.get("weightKg"),
    bodyConditionScore: formData.get("bodyConditionScore"),
    notes: formData.get("notes") || undefined,
  });
  if (!parsed.success) redirect("/growth?error=invalid");

  const workspace = await getWorkspaceContext();
  if (!workspace) redirect("/setup?error=not-configured");
  if (!["owner", "admin", "farm_manager", "worker"].includes(workspace.membership.role)) {
    redirect("/growth?error=permission");
  }

  const { data: animal } = await workspace.supabase.from("animals")
    .select("id").eq("id", parsed.data.animalId)
    .eq("organization_id", workspace.organization.id).maybeSingle();
  if (!animal) redirect("/growth?error=animal");

  const { error } = await workspace.supabase.from("weight_records").insert({
    organization_id: workspace.organization.id,
    animal_id: parsed.data.animalId,
    measured_at: parsed.data.measuredAt,
    weight_kg: parsed.data.weightKg,
    body_condition_score: parsed.data.bodyConditionScore ?? null,
    notes: parsed.data.notes ?? null,
    recorded_by: workspace.user.id,
  });

  if (error?.code === "23505") redirect("/growth?error=duplicate");
  if (error) redirect("/growth?error=save");
  redirect("/growth?created=1");
}
