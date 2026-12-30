"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { getWorkspaceContext } from "@/lib/workspace";

const schema = z.object({
  farmId: z.uuid(), direction: z.enum(["in", "out"]),
  item: z.string().trim().min(2).max(120), unit: z.string().trim().min(1).max(20),
  quantity: z.coerce.number().positive().max(1000000), notes: z.string().trim().max(500).optional(),
});

export async function recordStock(formData: FormData) {
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) redirect("/inventory?error=1");
  const workspace = await getWorkspaceContext();
  if (!workspace) redirect("/setup");
  const { farmId, direction, item, unit, quantity, notes } = parsed.data;
  const { error } = await workspace.supabase.from("stock_movements").insert({
    organization_id: workspace.organization.id, farm_id: farmId, item, unit,
    quantity: direction === "out" ? -quantity : quantity, notes: notes || null,
  });
  redirect(error ? "/inventory?error=1" : "/inventory");
}
