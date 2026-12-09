import { NextResponse } from "next/server";
import {
  createRoom,
  getStoreDiagnostics,
  joinRoom,
  performRoomAction,
  syncRoom,
  type RoomActionPayload,
} from "@/lib/server/roomStore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Unified single-endpoint room API.
 * Consolidating create, join, state sync, and actions into one route ensures
 * all requests share the same serverless instance, in-memory LRU cache, and /tmp directory.
 */
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    if (searchParams.get("op") === "stats") {
      const diag = getStoreDiagnostics();
      return NextResponse.json({
        ok: true,
        cachedRooms: diag.cachedRooms,
        activeLocks: diag.activeLocks,
      });
    }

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

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      op?: "create" | "join" | "action";
      password?: string;
      mapId?: string;
      playerName?: string;
      roomId?: string;
      token?: string;
      action?: RoomActionPayload;
    };

    if (body.op === "create") {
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
    }

    if (body.op === "join") {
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
    }

    if (body.op === "action") {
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
    }

    return NextResponse.json({ error: "عملیات نامعتبر است." }, { status: 400 });
  } catch {
    return NextResponse.json(
      { error: "خطا در پردازش درخواست اتاق." },
      { status: 500 }
    );
  }
}
