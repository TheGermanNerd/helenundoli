import { getDb, listRsvps } from "@/lib/db";
import { managedGuests } from "@/lib/rsvp";
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  SEAT_COUNT_MAX,
  SEAT_COUNT_MIN,
  TABLE_LIMIT,
  TABLE_NAME_LIMIT,
  type SeatingGuest,
  type SeatingPlan,
  type TableShape,
} from "@/lib/seating-types";

export {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  SEAT_COUNT_MAX,
  SEAT_COUNT_MIN,
  TABLE_LIMIT,
  TABLE_NAME_LIMIT,
  type SeatingGuest,
  type SeatingPlan,
  type SeatingSeat,
  type SeatingTable,
  type TableShape,
} from "@/lib/seating-types";

type TableRow = {
  id: number;
  name: string;
  shape: string;
  seat_count: number;
  x: number;
  y: number;
};

type AssignmentRow = {
  table_id: number;
  seat_index: number;
  rsvp_id: number;
  guest_index: number;
};

type Result<T = undefined> = { ok: true; value: T } | { ok: false; error: string };

function isShape(value: string): value is TableShape {
  return value === "round" || value === "rect";
}

function guestKey(rsvpId: number, guestIndex: number) {
  return `${rsvpId}:${guestIndex}`;
}

function cleanName(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function attendingGuests(): SeatingGuest[] {
  const guests: SeatingGuest[] = [];
  for (const row of listRsvps()) {
    managedGuests(row).forEach((guest, guestIndex) => {
      if (!guest.attending) return;
      guests.push({
        rsvpId: row.id,
        guestIndex,
        name: guest.name,
        partyName: row.name,
      });
    });
  }
  return guests;
}

function pruneStaleAssignments(guests: SeatingGuest[]) {
  const allowed = new Set(guests.map((guest) => guestKey(guest.rsvpId, guest.guestIndex)));
  const rows = getDb()
    .prepare("SELECT table_id, seat_index, rsvp_id, guest_index FROM seating_assignments")
    .all() as AssignmentRow[];
  const drop = getDb().prepare(
    "DELETE FROM seating_assignments WHERE table_id = ? AND seat_index = ?",
  );
  for (const row of rows) {
    if (!allowed.has(guestKey(row.rsvp_id, row.guest_index))) {
      drop.run(row.table_id, row.seat_index);
    }
  }
}

function nextTableName() {
  const count = getDb().prepare("SELECT COUNT(*) AS count FROM seating_tables").get() as { count: number };
  return `Tisch ${count.count + 1}`;
}

function tablesOverlap(left: { x: number; y: number }, right: { x: number; y: number }) {
  const size = 340;
  return left.x < right.x + size && left.x + size > right.x && left.y < right.y + size && left.y + size > right.y;
}

function nextTablePosition() {
  const tables = getDb().prepare("SELECT x, y FROM seating_tables").all() as { x: number; y: number }[];
  for (let index = 0; index < TABLE_LIMIT; index += 1) {
    const position = {
      x: 40 + (index % 4) * 360,
      y: 40 + Math.floor(index / 4) * 360,
    };
    if (!tables.some((table) => tablesOverlap(position, table))) return position;
  }
  return { x: 40, y: 40 };
}

export function loadSeatingPlan(): SeatingPlan {
  const guests = attendingGuests();
  pruneStaleAssignments(guests);
  const guestMap = new Map(guests.map((guest) => [guestKey(guest.rsvpId, guest.guestIndex), guest]));
  const tables = getDb()
    .prepare("SELECT id, name, shape, seat_count, x, y FROM seating_tables ORDER BY id ASC")
    .all() as TableRow[];
  const assignments = getDb()
    .prepare("SELECT table_id, seat_index, rsvp_id, guest_index FROM seating_assignments")
    .all() as AssignmentRow[];
  const seated = new Set<string>();
  const byTable = new Map<number, Map<number, SeatingGuest>>();

  for (const assignment of assignments) {
    const guest = guestMap.get(guestKey(assignment.rsvp_id, assignment.guest_index));
    if (!guest) continue;
    const seats = byTable.get(assignment.table_id) ?? new Map<number, SeatingGuest>();
    seats.set(assignment.seat_index, guest);
    byTable.set(assignment.table_id, seats);
    seated.add(guestKey(guest.rsvpId, guest.guestIndex));
  }

  return {
    tables: tables.flatMap((table) => {
      if (!isShape(table.shape)) return [];
      const occupied = byTable.get(table.id) ?? new Map<number, SeatingGuest>();
      return [
        {
          id: table.id,
          name: table.name,
          shape: table.shape,
          seatCount: table.seat_count,
          x: table.x,
          y: table.y,
          seats: Array.from({ length: table.seat_count }, (_, index) => ({
            index,
            guest: occupied.get(index) ?? null,
          })),
        },
      ];
    }),
    unseated: guests.filter((guest) => !seated.has(guestKey(guest.rsvpId, guest.guestIndex))),
  };
}

export function addSeatingTable(shape: TableShape): Result<SeatingPlan> {
  const count = getDb().prepare("SELECT COUNT(*) AS count FROM seating_tables").get() as { count: number };
  if (count.count >= TABLE_LIMIT) {
    return { ok: false, error: "Mehr als 40 Tische passen nicht auf den Plan." };
  }

  const position = nextTablePosition();
  getDb()
    .prepare(
      `INSERT INTO seating_tables (name, shape, seat_count, x, y)
       VALUES (@name, @shape, @seatCount, @x, @y)`,
    )
    .run({
      name: nextTableName(),
      shape,
      seatCount: 8,
      x: position.x,
      y: position.y,
    });
  return { ok: true, value: loadSeatingPlan() };
}

export function updateSeatingTable(
  id: number,
  patch: { name?: string; seatCount?: number; x?: number; y?: number },
): Result<SeatingPlan> {
  const table = getDb()
    .prepare("SELECT id, name, shape, seat_count, x, y FROM seating_tables WHERE id = ?")
    .get(id) as TableRow | undefined;
  if (!table) return { ok: false, error: "Diesen Tisch gibt es nicht mehr." };

  const name = patch.name === undefined ? table.name : cleanName(patch.name);
  if (!name) return { ok: false, error: "Jeder Tisch braucht einen Namen." };
  if (name.length > TABLE_NAME_LIMIT) return { ok: false, error: "Der Tischname ist zu lang." };

  const seatCount = patch.seatCount === undefined ? table.seat_count : patch.seatCount;
  if (!Number.isInteger(seatCount) || seatCount < SEAT_COUNT_MIN || seatCount > SEAT_COUNT_MAX) {
    return { ok: false, error: "Ein Tisch hat zwischen 1 und 20 Plätzen." };
  }

  const x = patch.x === undefined ? table.x : patch.x;
  const y = patch.y === undefined ? table.y : patch.y;
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    return { ok: false, error: "Die Position des Tisches konnte nicht gelesen werden." };
  }

  const database = getDb();
  const save = database.transaction(() => {
    database
      .prepare(
        `UPDATE seating_tables
         SET name = @name, seat_count = @seatCount, x = @x, y = @y
         WHERE id = @id`,
      )
      .run({
        id,
        name,
        seatCount,
        x: clamp(x, 0, CANVAS_WIDTH),
        y: clamp(y, 0, CANVAS_HEIGHT),
      });
    if (seatCount < table.seat_count) {
      database
        .prepare("DELETE FROM seating_assignments WHERE table_id = ? AND seat_index >= ?")
        .run(id, seatCount);
    }
  });
  save();
  return { ok: true, value: loadSeatingPlan() };
}

export function deleteSeatingTable(id: number): Result<SeatingPlan> {
  const result = getDb().prepare("DELETE FROM seating_tables WHERE id = ?").run(id);
  if (result.changes === 0) return { ok: false, error: "Diesen Tisch gibt es nicht mehr." };
  return { ok: true, value: loadSeatingPlan() };
}

function findAttendingGuest(rsvpId: number, guestIndex: number) {
  return attendingGuests().find((guest) => guest.rsvpId === rsvpId && guest.guestIndex === guestIndex) ?? null;
}

export function assignSeatingGuest(
  tableId: number,
  seatIndex: number,
  rsvpId: number,
  guestIndex: number,
): Result<SeatingPlan> {
  const table = getDb()
    .prepare("SELECT id, seat_count FROM seating_tables WHERE id = ?")
    .get(tableId) as { id: number; seat_count: number } | undefined;
  if (!table) return { ok: false, error: "Diesen Tisch gibt es nicht mehr." };
  if (!Number.isInteger(seatIndex) || seatIndex < 0 || seatIndex >= table.seat_count) {
    return { ok: false, error: "Diesen Platz gibt es an dem Tisch nicht." };
  }
  if (!findAttendingGuest(rsvpId, guestIndex)) {
    return { ok: false, error: "Dieser Gast kommt nicht zur Feier." };
  }

  const database = getDb();
  const current = database
    .prepare("SELECT table_id, seat_index FROM seating_assignments WHERE rsvp_id = ? AND guest_index = ?")
    .get(rsvpId, guestIndex) as { table_id: number; seat_index: number } | undefined;
  const occupant = database
    .prepare("SELECT rsvp_id, guest_index FROM seating_assignments WHERE table_id = ? AND seat_index = ?")
    .get(tableId, seatIndex) as { rsvp_id: number; guest_index: number } | undefined;

  if (occupant && occupant.rsvp_id === rsvpId && occupant.guest_index === guestIndex) {
    return { ok: true, value: loadSeatingPlan() };
  }
  if (occupant && !current) {
    return { ok: false, error: "Dieser Platz ist schon besetzt." };
  }

  const save = database.transaction(() => {
    if (current) {
      database
        .prepare("DELETE FROM seating_assignments WHERE rsvp_id = ? AND guest_index = ?")
        .run(rsvpId, guestIndex);
    }
    if (occupant) {
      database
        .prepare("DELETE FROM seating_assignments WHERE table_id = ? AND seat_index = ?")
        .run(tableId, seatIndex);
    }
    database
      .prepare(
        `INSERT INTO seating_assignments (table_id, seat_index, rsvp_id, guest_index)
         VALUES (?, ?, ?, ?)`,
      )
      .run(tableId, seatIndex, rsvpId, guestIndex);
    if (occupant && current) {
      database
        .prepare(
          `INSERT INTO seating_assignments (table_id, seat_index, rsvp_id, guest_index)
           VALUES (?, ?, ?, ?)`,
        )
        .run(current.table_id, current.seat_index, occupant.rsvp_id, occupant.guest_index);
    }
  });
  save();
  return { ok: true, value: loadSeatingPlan() };
}

export function unassignSeatingGuest(rsvpId: number, guestIndex: number): Result<SeatingPlan> {
  getDb()
    .prepare("DELETE FROM seating_assignments WHERE rsvp_id = ? AND guest_index = ?")
    .run(rsvpId, guestIndex);
  return { ok: true, value: loadSeatingPlan() };
}

export function parseTableShape(value: unknown): TableShape | null {
  return value === "round" || value === "rect" ? value : null;
}
