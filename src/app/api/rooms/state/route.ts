import { NextResponse } from "next/server";
import { syncRoom } from "@/lib/server/roomStore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const roomId = searchParams.get("roomId") ?? "";
    const token = searchParams.get("token") ?? "";

    const result = await syncRoom({ roomId, token });
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json(
      { snapshot: result.snapshot },
      {
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate",
        },
      }
    );
  } catch {
    return NextResponse.json(
      { error: "خطا در همگام‌سازی وضعیت بازی." },
      { status: 500 }
    );
  }
}
