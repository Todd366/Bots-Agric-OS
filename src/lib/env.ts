export type PublicSupabaseConfig = {
  url: string;
  publishableKey: string;
};

export function getPublicSupabaseConfig(): PublicSupabaseConfig | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!url || !publishableKey || publishableKey.startsWith("sb_secret_")) return null;

  try {
    const parsed = new URL(url);
    const localHttp = process.env.NODE_ENV !== "production"
      && parsed.protocol === "http:"
      && ["localhost", "127.0.0.1"].includes(parsed.hostname);
    if (parsed.protocol !== "https:" && !localHttp) return null;
    if (parsed.username || parsed.password || parsed.search || parsed.hash) return null;
    return { url: parsed.origin, publishableKey };
  } catch {
    return null;
  }
}

export function getSiteOrigin(): string | null {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (!configured) {
    return process.env.NODE_ENV === "development" ? "http://localhost:3000" : null;
  }
  try {
    const parsed = new URL(configured);
    const localHttp = process.env.NODE_ENV !== "production"
      && parsed.protocol === "http:"
      && ["localhost", "127.0.0.1"].includes(parsed.hostname);
    if (parsed.protocol !== "https:" && !localHttp) return null;
    if (parsed.username || parsed.password || parsed.search || parsed.hash) return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

export function getRuntimeReadiness() {
  const supabase = getPublicSupabaseConfig();
  const siteOrigin = getSiteOrigin();
  const invitationSecret = Boolean(
    process.env.SUPABASE_SECRET_KEY?.trim()
    || process.env.SUPABASE_SERVICE_ROLE_KEY?.trim(),
  );
  return {
    appConfigured: Boolean(supabase && siteOrigin),
    supabaseConfigured: Boolean(supabase),
    siteOriginConfigured: Boolean(siteOrigin),
    invitationsConfigured: invitationSecret,
  };
}
