import { NextResponse } from "next/server";
import {
  performRoomAction,
  type RoomActionPayload,
} from "@/lib/server/roomStore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      roomId?: string;
      token?: string;
      action?: RoomActionPayload;
    };

    if (!body.roomId || !body.token || !body.action) {
      return NextResponse.json(
        { error: "اطلاعات درخواست ناقص است." },
        { status: 400 }
      );
    }

    const result = await performRoomAction({
      roomId: body.roomId,
      token: body.token,
      action: body.action,
    });

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json({ snapshot: result.snapshot });
  } catch {
    return NextResponse.json(
      { error: "خطا در پردازش دستور بازی." },
      { status: 500 }
    );
  }
}
