"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { getWorkspaceContext } from "@/lib/workspace";

const optionalDate = z.preprocess((value) => value === "" || value === null ? undefined : value, z.iso.date().optional());
const optionalParent = z.preprocess((value) => value === "" || value === null ? undefined : value, z.uuid().optional());
const optionalPrice = z.preprocess((value) => value === "" || value === null ? undefined : Number(value), z.number().finite().nonnegative().optional());

const animalSchema = z.object({
  farmId: z.string().uuid(),
  tagNumber: z.string().trim().min(1).max(80),
  name: z.string().trim().max(120).optional(),
  species: z.string().trim().min(1).max(80),
  breed: z.string().trim().max(100).optional(),
  sex: z.enum(["male", "female", "unknown"]),
  motherId: optionalParent,
  fatherId: optionalParent,
  dateOfBirth: optionalDate,
  acquiredAt: optionalDate,
  acquisitionPrice: optionalPrice,
  notes: z.string().trim().max(2000).optional(),
});

export async function registerAnimal(formData: FormData) {
  const parsed = animalSchema.safeParse({
    farmId: formData.get("farmId"),
    tagNumber: formData.get("tagNumber"),
    name: formData.get("name") || undefined,
    species: formData.get("species"),
    breed: formData.get("breed") || undefined,
    sex: formData.get("sex"),
    motherId: formData.get("motherId"),
    fatherId: formData.get("fatherId"),
    dateOfBirth: formData.get("dateOfBirth"),
    acquiredAt: formData.get("acquiredAt"),
    acquisitionPrice: formData.get("acquisitionPrice"),
    notes: formData.get("notes") || undefined,
  });

  if (!parsed.success) redirect("/livestock?error=invalid");

  const workspace = await getWorkspaceContext();
  if (!workspace) redirect("/setup?error=not-configured");

  const selectedFarm = workspace.farms.find((farm) => farm.id === parsed.data.farmId);
  if (!selectedFarm) redirect("/livestock?error=farm");

  const { error } = await workspace.supabase.rpc("register_animal", {
    p_organization_id: workspace.organization.id,
    p_farm_id: parsed.data.farmId,
    p_tag_number: parsed.data.tagNumber,
    p_name: parsed.data.name ?? null,
    p_species: parsed.data.species,
    p_breed: parsed.data.breed ?? null,
    p_sex: parsed.data.sex,
    p_date_of_birth: parsed.data.dateOfBirth ?? null,
    p_acquired_at: parsed.data.acquiredAt ?? null,
    p_acquisition_price: parsed.data.acquisitionPrice ?? null,
    p_mother_id: parsed.data.motherId ?? null,
    p_father_id: parsed.data.fatherId ?? null,
    p_notes: parsed.data.notes ?? null,
  });

  if (error) {
    if (error.code === "23505") redirect("/livestock?error=duplicate");
    redirect("/livestock?error=save");
  }

  redirect("/livestock?created=1");
}
