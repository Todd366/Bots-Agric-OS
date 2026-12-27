"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { getWorkspaceContext } from "@/lib/workspace";

const optionalMoney = z.preprocess((value) => value === "" || value === null ? undefined : Number(value), z.number().finite().nonnegative().optional());
const batchSchema = z.object({
  farmId: z.uuid(),
  batchCode: z.string().trim().min(1).max(80),
  productionType: z.enum(["broiler", "layer", "breeder", "other"]),
  breed: z.string().trim().max(120).optional(),
  placedOn: z.iso.date(),
  initialCount: z.preprocess((value) => Number(value), z.number().int().positive().max(1000000)),
  source: z.string().trim().max(160).optional(),
  costPerBird: optionalMoney,
  notes: z.string().trim().max(2000).optional(),
});
const eventSchema = z.object({
  batchId: z.uuid(),
  eventType: z.enum(["mortality", "vaccination", "treatment", "feed", "weight_sample", "transfer_out", "transfer_in", "slaughter", "note"]),
  eventDate: z.iso.date(),
  quantity: z.preprocess((value) => value === "" || value === null ? 0 : Number(value), z.number().int().min(0).max(1000000)),
  cost: optionalMoney,
  averageWeightKg: z.preprocess((value) => value === "" || value === null ? undefined : Number(value), z.number().finite().positive().optional()),
  medicine: z.string().trim().max(160).optional(),
  dosage: z.string().trim().max(120).optional(),
  notes: z.string().trim().max(2000).optional(),
});

export async function registerPoultryBatch(formData: FormData) {
  const parsed = batchSchema.safeParse({
    farmId: formData.get("farmId"),
    batchCode: formData.get("batchCode"),
    productionType: formData.get("productionType"),
    breed: formData.get("breed") || undefined,
    placedOn: formData.get("placedOn"),
    initialCount: formData.get("initialCount"),
    source: formData.get("source") || undefined,
    costPerBird: formData.get("costPerBird"),
    notes: formData.get("notes") || undefined,
  });
  if (!parsed.success) redirect("/poultry?error=invalid");

  const workspace = await getWorkspaceContext();
  if (!workspace) redirect("/setup?error=not-configured");
  if (!["owner", "admin", "farm_manager"].includes(workspace.membership.role)) redirect("/poultry?error=permission");
  if (!workspace.farms.some((farm) => farm.id === parsed.data.farmId)) redirect("/poultry?error=farm");

  const { error } = await workspace.supabase.rpc("register_poultry_batch", {
    p_organization_id: workspace.organization.id,
    p_farm_id: parsed.data.farmId,
    p_batch_code: parsed.data.batchCode,
    p_production_type: parsed.data.productionType,
    p_breed: parsed.data.breed ?? null,
    p_placed_on: parsed.data.placedOn,
    p_initial_count: parsed.data.initialCount,
    p_source: parsed.data.source ?? null,
    p_cost_per_bird: parsed.data.costPerBird ?? null,
    p_notes: parsed.data.notes ?? null,
  });
  if (error?.code === "23505") redirect("/poultry?error=duplicate");
  if (error) redirect("/poultry?error=save");
  redirect("/poultry?created=1");
}

export async function recordPoultryEvent(formData: FormData) {
  const parsed = eventSchema.safeParse({
    batchId: formData.get("batchId"),
    eventType: formData.get("eventType"),
    eventDate: formData.get("eventDate"),
    quantity: formData.get("quantity"),
    cost: formData.get("cost"),
    averageWeightKg: formData.get("averageWeightKg"),
    medicine: formData.get("medicine") || undefined,
    dosage: formData.get("dosage") || undefined,
    notes: formData.get("notes") || undefined,
  });
  if (!parsed.success) redirect("/poultry?error=invalid");

  const workspace = await getWorkspaceContext();
  if (!workspace) redirect("/setup?error=not-configured");
  if (!["owner", "admin", "farm_manager", "worker"].includes(workspace.membership.role)) redirect("/poultry?error=permission");

  const { error } = await workspace.supabase.rpc("record_poultry_batch_event", {
    p_organization_id: workspace.organization.id,
    p_batch_id: parsed.data.batchId,
    p_event_type: parsed.data.eventType,
    p_event_date: parsed.data.eventDate,
    p_quantity: parsed.data.quantity,
    p_cost: parsed.data.cost ?? null,
    p_average_weight_kg: parsed.data.averageWeightKg ?? null,
    p_medicine: parsed.data.medicine ?? null,
    p_dosage: parsed.data.dosage ?? null,
    p_notes: parsed.data.notes ?? null,
  });
  if (error) redirect("/poultry?error=event");
  redirect("/poultry?event=1");
}
