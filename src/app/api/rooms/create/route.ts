import { NextResponse } from "next/server";
import { createRoom } from "@/lib/server/roomStore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      password?: string;
      mapId?: string;
      playerName?: string;
    };

    const result = await createRoom({
      password: body.password ?? "",
      mapId: body.mapId,
      playerName: body.playerName,
    });

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json({
      token: result.token,
      snapshot: result.snapshot,
    });
  } catch {
    return NextResponse.json(
      { error: "خطا در ایجاد اتاق. لطفاً دوباره تلاش کنید." },
      { status: 500 }
    );
  }
}
