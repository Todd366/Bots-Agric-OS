"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { getWorkspaceContext } from "@/lib/workspace";

const schema = z.object({ farmId: z.uuid(), title: z.string().trim().min(2).max(160), dueOn: z.iso.date() });

export async function addTask(formData: FormData) {
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) redirect("/tasks?error=1");
  const workspace = await getWorkspaceContext();
  if (!workspace) redirect("/setup");
  const { error } = await workspace.supabase.from("farm_tasks").insert({
    organization_id: workspace.organization.id, farm_id: parsed.data.farmId,
    title: parsed.data.title, due_on: parsed.data.dueOn,
  });
  redirect(error ? "/tasks?error=1" : "/tasks");
}

export async function completeTask(formData: FormData) {
  const id = z.uuid().safeParse(formData.get("id"));
  const workspace = await getWorkspaceContext();
  if (!workspace || !id.success) redirect("/tasks?error=1");
  const { data, error } = await workspace.supabase.from("farm_tasks")
    .update({ status: "done", completed_at: new Date().toISOString() })
    .eq("id", id.data).eq("organization_id", workspace.organization.id).select("id");
  redirect(error || !data?.length ? "/tasks?error=1" : "/tasks");
}
