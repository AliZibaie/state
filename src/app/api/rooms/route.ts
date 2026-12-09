import { NextResponse } from "next/server";
import {
  createRoom,
  getStoreDiagnostics,
  joinRoom,
  performRoomAction,
  rehydrateRoom,
  syncRoom,
  type RoomActionPayload,
} from "@/lib/server/roomStore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const preferredRegion = "iad1";

/**
 * Unified single-endpoint room API pinned to one region.
 * Supports HMAC-signed room recovery envelopes so serverless containers with
 * ephemeral /tmp storage automatically self-heal without dropping active matches.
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
      {
        snapshot: result.snapshot,
        recoveryToken: result.recoveryToken,
      },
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
      op?: "create" | "join" | "action" | "rehydrate";
      password?: string;
      mapId?: string;
      playerName?: string;
      roomId?: string;
      token?: string;
      previousToken?: string;
      recoveryToken?: string;
      action?: RoomActionPayload;
    };

    if (body.op === "create") {
      const result = await createRoom({
        password: body.password ?? "",
        mapId: body.mapId,
        playerName: body.playerName,
      });
      if (!result.ok) {
        return NextResponse.json(
          { error: result.error, code: result.code },
          { status: result.status }
        );
      }
      return NextResponse.json({
        token: result.token,
        snapshot: result.snapshot,
        recoveryToken: result.recoveryToken,
      });
    }

    if (body.op === "join") {
      const result = await joinRoom({
        password: body.password ?? "",
        playerName: body.playerName,
        previousToken: body.previousToken,
        recoveryToken: body.recoveryToken,
      });
      if (!result.ok) {
        return NextResponse.json({ error: result.error }, { status: result.status });
      }
      return NextResponse.json({
        token: result.token,
        snapshot: result.snapshot,
        recoveryToken: result.recoveryToken,
      });
    }

    if (body.op === "rehydrate") {
      if (!body.recoveryToken || !body.token) {
        return NextResponse.json(
          { error: "اطلاعات بازیابی ناقص است." },
          { status: 400 }
        );
      }
      const result = await rehydrateRoom({
        recoveryToken: body.recoveryToken,
        token: body.token,
      });
      if (!result.ok) {
        return NextResponse.json({ error: result.error }, { status: result.status });
      }
      return NextResponse.json({
        snapshot: result.snapshot,
        recoveryToken: result.recoveryToken,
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
        recoveryToken: body.recoveryToken,
      });
      if (!result.ok) {
        return NextResponse.json({ error: result.error }, { status: result.status });
      }
      return NextResponse.json({
        snapshot: result.snapshot,
        recoveryToken: result.recoveryToken,
      });
    }

    return NextResponse.json({ error: "عملیات نامعتبر است." }, { status: 400 });
  } catch {
    return NextResponse.json(
      { error: "خطا در پردازش درخواست اتاق." },
      { status: 500 }
    );
  }
}
