"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { getWorkspaceContext } from "@/lib/workspace";

const memberRole = z.enum(["admin", "farm_manager", "veterinarian", "worker", "finance", "viewer"]);

export async function addMember(formData: FormData) {
  const parsed = z.object({ userId: z.uuid(), role: memberRole }).safeParse({
    userId: formData.get("userId"),
    role: formData.get("role"),
  });
  if (!parsed.success) redirect("/team?error=invalid");

  const workspace = await getWorkspaceContext();
  if (!workspace) redirect("/setup?error=not-configured");
  if (!["owner", "admin"].includes(workspace.membership.role)) redirect("/team?error=permission");

  const { error } = await workspace.supabase.rpc("add_organization_member", {
    p_organization_id: workspace.organization.id,
    p_user_id: parsed.data.userId,
    p_role: parsed.data.role,
  });
  if (error) redirect("/team?error=add");
  redirect("/team?added=1");
}

export async function manageMember(formData: FormData) {
  const parsed = z.object({
    userId: z.uuid(),
    role: memberRole,
    isActive: z.boolean(),
  }).safeParse({
    userId: formData.get("userId"),
    role: formData.get("role"),
    isActive: formData.get("isActive") === "on",
  });
  if (!parsed.success) redirect("/team?error=invalid");

  const workspace = await getWorkspaceContext();
  if (!workspace) redirect("/setup?error=not-configured");
  if (!["owner", "admin"].includes(workspace.membership.role)) redirect("/team?error=permission");

  const { error } = await workspace.supabase.rpc("manage_organization_member", {
    p_organization_id: workspace.organization.id,
    p_user_id: parsed.data.userId,
    p_role: parsed.data.role,
    p_is_active: parsed.data.isActive,
  });
  if (error) redirect("/team?error=manage");
  redirect("/team?updated=1");
}
