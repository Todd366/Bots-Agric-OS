"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { getWorkspaceContext } from "@/lib/workspace";

const schema = z.object({
  farmId: z.uuid(),
  entryType: z.enum(["income", "expense"]),
  category: z.string().trim().min(1).max(80),
  description: z.string().trim().min(1).max(240),
  amount: z.preprocess((value) => Number(value), z.number().finite().positive().max(100000000000)),
  occurredOn: z.iso.date(),
  reference: z.string().trim().max(120).optional(),
});

export async function recordFinanceEntry(formData: FormData) {
  const parsed = schema.safeParse({
    farmId: formData.get("farmId"),
    entryType: formData.get("entryType"),
    category: formData.get("category"),
    description: formData.get("description"),
    amount: formData.get("amount"),
    occurredOn: formData.get("occurredOn"),
    reference: formData.get("reference") || undefined,
  });
  if (!parsed.success) redirect("/finance?error=invalid");

  const workspace = await getWorkspaceContext();
  if (!workspace) redirect("/setup?error=not-configured");
  if (!["owner", "admin", "farm_manager", "finance"].includes(workspace.membership.role)) {
    redirect("/finance?error=permission");
  }
  if (!workspace.farms.some((farm) => farm.id === parsed.data.farmId)) redirect("/finance?error=farm");

  const { error } = await workspace.supabase.from("finance_entries").insert({
    organization_id: workspace.organization.id,
    farm_id: parsed.data.farmId,
    entry_type: parsed.data.entryType,
    category: parsed.data.category,
    description: parsed.data.description,
    amount: parsed.data.amount,
    currency_code: workspace.organization.currency_code,
    occurred_on: parsed.data.occurredOn,
    reference: parsed.data.reference ?? null,
    recorded_by: workspace.user.id,
  });
  if (error) redirect("/finance?error=save");
  redirect("/finance?created=1");
}
