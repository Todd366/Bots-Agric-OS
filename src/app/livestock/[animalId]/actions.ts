"use server";

import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getWorkspaceContext } from "@/lib/workspace";

const optionalDate = z.preprocess((value) => value === "" || value === null ? undefined : value, z.iso.date().optional());
const optionalText = (max: number) => z.preprocess((value) => value === "" || value === null ? undefined : value, z.string().trim().max(max).optional());

const profileSchema = z.object({
  animalId: z.uuid(),
  name: optionalText(120),
  breed: optionalText(100),
  sex: z.enum(["male", "female", "unknown"]),
  dateOfBirth: optionalDate,
  notes: optionalText(2000),
});

const eventSchema = z.object({
  animalId: z.uuid(),
  eventType: z.enum(["sale", "transfer_in", "transfer_out", "death", "slaughter", "status_change", "note"]),
  occurredAt: z.string().min(1).max(40),
  notes: optionalText(2000),
  newStatus: z.enum(["active", "missing"]).optional(),
  newFarmId: z.preprocess((value) => value === "" || value === null ? undefined : value, z.uuid().optional()),
});

export async function updateAnimalProfile(formData: FormData) {
  const parsed = profileSchema.safeParse({
    animalId: formData.get("animalId"),
    name: formData.get("name"),
    breed: formData.get("breed"),
    sex: formData.get("sex"),
    dateOfBirth: formData.get("dateOfBirth"),
    notes: formData.get("notes"),
  });
  if (!parsed.success) redirect("/livestock?error=invalid");

  const workspace = await getWorkspaceContext();
  if (!workspace) redirect("/setup?error=not-configured");

  const { error, data } = await workspace.supabase
    .from("animals")
    .update({
      name: parsed.data.name ?? null,
      breed: parsed.data.breed ?? null,
      sex: parsed.data.sex,
      date_of_birth: parsed.data.dateOfBirth ?? null,
      notes: parsed.data.notes ?? null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", parsed.data.animalId)
    .eq("organization_id", workspace.organization.id)
    .select("id")
    .maybeSingle();

  if (error || !data) redirect("/livestock/" + parsed.data.animalId + "?error=profile");
  redirect("/livestock/" + parsed.data.animalId + "?saved=1");
}

export async function recordAnimalEvent(formData: FormData) {
  const parsed = eventSchema.safeParse({
    animalId: formData.get("animalId"),
    eventType: formData.get("eventType"),
    occurredAt: formData.get("occurredAt"),
    notes: formData.get("notes"),
    newStatus: formData.get("newStatus") || undefined,
    newFarmId: formData.get("newFarmId"),
  });
  if (!parsed.success) redirect("/livestock?error=invalid");

  const occurredAt = new Date(parsed.data.occurredAt);
  if (Number.isNaN(occurredAt.getTime())) redirect("/livestock/" + parsed.data.animalId + "?error=event-date");
  if (parsed.data.eventType === "status_change" && !parsed.data.newStatus) {
    redirect("/livestock/" + parsed.data.animalId + "?error=status");
  }
  if (parsed.data.eventType === "transfer_in" && !parsed.data.newFarmId) {
    redirect("/livestock/" + parsed.data.animalId + "?error=farm");
  }

  const workspace = await getWorkspaceContext();
  if (!workspace) redirect("/setup?error=not-configured");
  if (parsed.data.newFarmId && !workspace.farms.some((farm) => farm.id === parsed.data.newFarmId)) {
    redirect("/livestock/" + parsed.data.animalId + "?error=farm");
  }

  const details = parsed.data.eventType === "status_change"
    ? { new_status: parsed.data.newStatus }
    : {};

  const { error } = await workspace.supabase.rpc("record_animal_event", {
    p_organization_id: workspace.organization.id,
    p_animal_id: parsed.data.animalId,
    p_event_type: parsed.data.eventType,
    p_occurred_at: occurredAt.toISOString(),
    p_details: details,
    p_notes: parsed.data.notes ?? null,
    p_new_farm_id: parsed.data.newFarmId ?? null,
  });

  if (error) redirect("/livestock/" + parsed.data.animalId + "?error=event");
  redirect("/livestock/" + parsed.data.animalId + "?event=1");
}

export async function uploadAnimalPhoto(formData: FormData) {
  const animalId = z.uuid().safeParse(formData.get("animalId"));
  const file = formData.get("photo");
  if (!animalId.success || !(file instanceof File)) redirect("/livestock?error=photo");
  if (file.size < 1 || file.size > 10 * 1024 * 1024) {
    redirect("/livestock/" + animalId.data + "?error=photo-size");
  }
  const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
  if (!allowedTypes.has(file.type)) redirect("/livestock/" + animalId.data + "?error=photo-type");

  const workspace = await getWorkspaceContext();
  if (!workspace) redirect("/setup?error=not-configured");

  const { data: animal } = await workspace.supabase
    .from("animals")
    .select("id")
    .eq("id", animalId.data)
    .eq("organization_id", workspace.organization.id)
    .maybeSingle();
  if (!animal) redirect("/livestock?error=animal");

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-100) || "animal-photo";
  const storagePath = workspace.organization.id + "/" + animalId.data + "/" + randomUUID() + "-" + safeName;
  const { error: uploadError } = await workspace.supabase.storage
    .from("animal-media")
    .upload(storagePath, file, { contentType: file.type, upsert: false });
  if (uploadError) redirect("/livestock/" + animalId.data + "?error=photo-upload");

  const { error: metadataError } = await workspace.supabase.from("animal_media").insert({
    organization_id: workspace.organization.id,
    animal_id: animalId.data,
    storage_path: storagePath,
    content_type: file.type,
    byte_size: file.size,
    uploaded_by: workspace.user.id,
  });

  if (metadataError) {
    await workspace.supabase.storage.from("animal-media").remove([storagePath]);
    redirect("/livestock/" + animalId.data + "?error=photo-save");
  }

  redirect("/livestock/" + animalId.data + "?photo=1");
}
