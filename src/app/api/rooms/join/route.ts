import { NextResponse } from "next/server";
import { joinRoom } from "@/lib/server/roomStore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      password?: string;
      playerName?: string;
    };

    const result = await joinRoom({
      password: body.password ?? "",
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
      { error: "خطا در ورود به اتاق. لطفاً دوباره تلاش کنید." },
      { status: 500 }
    );
  }
}
