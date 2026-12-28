import { NextResponse } from "next/server";
import { isAuthenticated } from "@/lib/auth";
import {
  addSeatingTable,
  assignSeatingGuest,
  deleteSeatingTable,
  parseTableShape,
  unassignSeatingGuest,
  updateSeatingTable,
} from "@/lib/seating";

const noStore = { "Cache-Control": "no-store" };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readInt(value: unknown) {
  return typeof value === "number" && Number.isInteger(value) ? value : null;
}

function readNumber(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export async function POST(request: Request) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Bitte zuerst anmelden." }, { status: 401, headers: noStore });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Die Änderung konnte nicht gelesen werden." }, { status: 400, headers: noStore });
  }

  if (!isRecord(body) || typeof body.action !== "string") {
    return NextResponse.json({ error: "Diese Aktion gibt es nicht." }, { status: 400, headers: noStore });
  }

  try {
    let result:
      | { ok: true; value: unknown }
      | { ok: false; error: string }
      | null = null;

    if (body.action === "addTable") {
      const shape = parseTableShape(body.shape);
      result = shape ? addSeatingTable(shape) : { ok: false, error: "Diese Tischform gibt es nicht." };
    } else if (body.action === "updateTable") {
      const id = readInt(body.id);
      if (id === null || id < 1) {
        result = { ok: false, error: "Diesen Tisch gibt es nicht mehr." };
      } else {
        const patch: { name?: string; seatCount?: number; x?: number; y?: number } = {};
        if (typeof body.name === "string") patch.name = body.name;
        if (body.seatCount !== undefined) {
          const seatCount = readInt(body.seatCount);
          if (seatCount === null) {
            result = { ok: false, error: "Ein Tisch hat zwischen 1 und 20 Plätzen." };
          } else {
            patch.seatCount = seatCount;
          }
        }
        if (result === null && body.x !== undefined) {
          const x = readNumber(body.x);
          if (x === null) result = { ok: false, error: "Die Position des Tisches konnte nicht gelesen werden." };
          else patch.x = x;
        }
        if (result === null && body.y !== undefined) {
          const y = readNumber(body.y);
          if (y === null) result = { ok: false, error: "Die Position des Tisches konnte nicht gelesen werden." };
          else patch.y = y;
        }
        if (result === null) result = updateSeatingTable(id, patch);
      }
    } else if (body.action === "deleteTable") {
      const id = readInt(body.id);
      result = id !== null && id > 0 ? deleteSeatingTable(id) : { ok: false, error: "Diesen Tisch gibt es nicht mehr." };
    } else if (body.action === "assign") {
      const tableId = readInt(body.tableId);
      const seatIndex = readInt(body.seatIndex);
      const rsvpId = readInt(body.rsvpId);
      const guestIndex = readInt(body.guestIndex);
      result =
        tableId !== null && seatIndex !== null && rsvpId !== null && guestIndex !== null
          ? assignSeatingGuest(tableId, seatIndex, rsvpId, guestIndex)
          : { ok: false, error: "Die Zuordnung konnte nicht gelesen werden." };
    } else if (body.action === "unassign") {
      const rsvpId = readInt(body.rsvpId);
      const guestIndex = readInt(body.guestIndex);
      result =
        rsvpId !== null && guestIndex !== null
          ? unassignSeatingGuest(rsvpId, guestIndex)
          : { ok: false, error: "Die Zuordnung konnte nicht gelesen werden." };
    }

    if (!result) {
      return NextResponse.json({ error: "Diese Aktion gibt es nicht." }, { status: 400, headers: noStore });
    }
    if (!result.ok) {
      const status = result.error.includes("nicht mehr") ? 404 : 400;
      return NextResponse.json({ error: result.error }, { status, headers: noStore });
    }
    return NextResponse.json({ ok: true, plan: result.value }, { headers: noStore });
  } catch {
    return NextResponse.json(
      { error: "Die Änderung konnte gerade nicht gespeichert werden." },
      { status: 500, headers: noStore },
    );
  }
}
