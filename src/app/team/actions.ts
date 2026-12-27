"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { getWorkspaceContext } from "@/lib/workspace";
import { createAdminClient } from "@/lib/supabase/admin";
import { authCallbackUrl } from "@/lib/auth-callback";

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


export async function inviteMember(formData: FormData) {
  const parsed = z.object({
    email: z.email().trim().max(254),
    displayName: z.string().trim().min(2).max(100).optional().or(z.literal("")),
    role: memberRole,
  }).safeParse({
    email: formData.get("email"),
    displayName: formData.get("displayName") || undefined,
    role: formData.get("role"),
  });
  if (!parsed.success) redirect("/team?error=invalid-invite");

  const workspace = await getWorkspaceContext();
  if (!workspace) redirect("/setup?error=not-configured");
  if (!["owner", "admin"].includes(workspace.membership.role)) redirect("/team?error=permission");
  if (parsed.data.role === "admin" && workspace.membership.role !== "owner") redirect("/team?error=permission");

  const admin = createAdminClient();
  if (!admin) redirect("/team?error=invites-not-configured");
  const redirectTo = authCallbackUrl("/set-password");
  if (!redirectTo) redirect("/team?error=callback-not-configured");

  const metadata = parsed.data.displayName ? { full_name: parsed.data.displayName } : {};
  const { data, error } = await admin.auth.admin.inviteUserByEmail(parsed.data.email, {
    data: metadata,
    redirectTo,
  });
  if (error || !data.user?.id) redirect("/team?error=invite");

  const { error: membershipError } = await workspace.supabase.rpc("add_organization_member", {
    p_organization_id: workspace.organization.id,
    p_user_id: data.user.id,
    p_role: parsed.data.role,
  });
  if (membershipError) {
    redirect("/team?error=membership-after-invite&userId=" + encodeURIComponent(data.user.id));
  }
  redirect("/team?invited=1");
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

 
export async function assignMemberFarms(formData: FormData) {
  const parsed = z.object({
    userId: z.uuid(),
    farmIds: z.array(z.uuid()).max(200),
  }).safeParse({
    userId: formData.get("userId"),
    farmIds: formData.getAll("farmIds"),
  });
  if (!parsed.success) redirect("/team?error=invalid-farm-assignment");

  const workspace = await getWorkspaceContext();
  if (!workspace) redirect("/setup?error=not-configured");
  if (!["owner", "admin"].includes(workspace.membership.role)) redirect("/team?error=permission");
  if (new Set(parsed.data.farmIds).size !== parsed.data.farmIds.length) redirect("/team?error=invalid-farm-assignment");

  const { data: target, error: targetError } = await workspace.supabase
    .from("memberships")
    .select("user_id, role, is_active")
    .eq("organization_id", workspace.organization.id)
    .eq("user_id", parsed.data.userId)
    .eq("is_active", true)
    .maybeSingle();
  if (targetError || !target) redirect("/team?error=member-not-found");
  if (target.role === "owner" || (workspace.membership.role === "admin" && target.role === "admin")) {
    redirect("/team?error=permission");
  }

  const allowedFarmIds = new Set(workspace.farms.map((farm) => farm.id));
  if (parsed.data.farmIds.some((farmId) => !allowedFarmIds.has(farmId))) {
    redirect("/team?error=invalid-farm-assignment");
  }

  const { error: scopeError } = await workspace.supabase
    .from("memberships")
    .update({ farm_access_mode: "assigned" })
    .eq("organization_id", workspace.organization.id)
    .eq("user_id", parsed.data.userId);
  if (scopeError) redirect("/team?error=farm-assignment");

  if (parsed.data.farmIds.length) {
    const rows = parsed.data.farmIds.map((farmId) => ({
      organization_id: workspace.organization.id,
      farm_id: farmId,
      user_id: parsed.data.userId,
      assigned_by: workspace.user.id,
      is_active: true,
    }));
    const { error } = await workspace.supabase
      .from("farm_memberships")
      .upsert(rows, { onConflict: "organization_id,farm_id,user_id" });
    if (error) redirect("/team?error=farm-assignment");
  }

  const { error: deactivateError } = await workspace.supabase
    .from("farm_memberships")
    .update({ is_active: false })
    .eq("organization_id", workspace.organization.id)
    .eq("user_id", parsed.data.userId)
    .eq("is_active", true)
    .not("farm_id", "in", `(${parsed.data.farmIds.join(",") || "00000000-0000-4000-8000-000000000000"})`);
  if (deactivateError) redirect("/team?error=farm-assignment");

  redirect("/team?farms-updated=1");
}
