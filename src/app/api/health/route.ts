import { NextResponse } from "next/server";
import { getRuntimeReadiness } from "@/lib/env";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const readiness = getRuntimeReadiness();
  const ready = readiness.appConfigured;
  return NextResponse.json(
    {
      service: "bots-agric-os",
      status: ready ? "ready" : "not_configured",
      checks: readiness,
      timestamp: new Date().toISOString(),
    },
    {
      status: ready ? 200 : 503,
      headers: { "Cache-Control": "no-store" },
    },
  );
}
