import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function getWorkspaceContext() {
  const supabase = await createClient();
  if (!supabase) return null;

  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) redirect("/login");

  const { data: memberships, error: membershipError } = await supabase
    .from("memberships")
    .select("organization_id, role")
    .eq("user_id", user.id)
    .eq("is_active", true);

  if (membershipError) throw new Error("Could not load your workspace memberships.");
  if (!memberships?.length) redirect("/setup");

  const organizationIds = memberships.map((item) => item.organization_id);
  const cookieStore = await cookies();
  const preferredId = cookieStore.get("active_organization_id")?.value;
  const membership = memberships.find((item) => item.organization_id === preferredId) ?? memberships[0];

  const [{ data: organizations, error: organizationsError }, { data: farms, error: farmsError }] = await Promise.all([
    supabase.from("organizations").select("id, name, currency_code").in("id", organizationIds).order("name"),
    supabase.from("farms").select("id, name").eq("organization_id", membership.organization_id).eq("is_active", true).order("name"),
  ]);

  if (organizationsError || !organizations?.length) throw new Error("Could not load your organisations.");
  if (farmsError) throw new Error("Could not load farms for this organisation.");

  const organization = organizations.find((item) => item.id === membership.organization_id);
  if (!organization) throw new Error("The selected organisation is unavailable.");

  return { supabase, user, membership, organization, organizations, farms: farms ?? [], memberships };
}
