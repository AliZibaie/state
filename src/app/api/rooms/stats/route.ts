import { NextResponse } from "next/server";
import { getStoreDiagnostics } from "@/lib/server/roomStore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const diag = getStoreDiagnostics();
  return NextResponse.json({
    ok: true,
    cachedRooms: diag.cachedRooms,
    activeLocks: diag.activeLocks,
  });
}
