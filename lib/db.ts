import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import {
  DEFAULT_MEALS,
  DEFAULT_RSVP_FIELDS,
  managedGuests,
  type ManagedGuest,
  type NewRsvp,
  type RsvpFieldRules,
} from "@/lib/rsvp";

export type RsvpRow = {
  id: number;
  name: string;
  email: string;
  attending: number;
  guest_count: number;
  guest_names: string | null;
  meal: string | null;
  events: string | null;
  message: string | null;
  guest_flags: string | null;
  created_at: string;
};

const globalForDb = globalThis as unknown as {
  __rsvpDb?: Database.Database;
  __schemaVersion?: number;
};

const SCHEMA_VERSION = 19;

function ensureSchema(database: Database.Database) {
  database.exec(`
    CREATE TABLE IF NOT EXISTS rsvps (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      attending INTEGER NOT NULL,
      guest_count INTEGER NOT NULL,
      guest_names TEXT,
      meal TEXT,
      message TEXT,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS photos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      caption TEXT,
      status TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'rejected')),
      filename TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS game_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      prize_title TEXT NOT NULL,
      prize_text TEXT NOT NULL,
      goal_points INTEGER NOT NULL CHECK (goal_points >= 1),
      enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1))
    );
    CREATE TABLE IF NOT EXISTS game_tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      position INTEGER NOT NULL,
      title TEXT NOT NULL,
      instruction TEXT NOT NULL,
      points INTEGER NOT NULL CHECK (points >= 1),
      token TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS game_players (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      token TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS game_completions (
      player_id INTEGER NOT NULL REFERENCES game_players(id) ON DELETE CASCADE,
      task_id INTEGER NOT NULL REFERENCES game_tasks(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL,
      PRIMARY KEY (player_id, task_id)
    );
    CREATE TABLE IF NOT EXISTS gallery_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
      button_enabled INTEGER NOT NULL DEFAULT 1 CHECK (button_enabled IN (0, 1)),
      auto_approve INTEGER NOT NULL DEFAULT 0 CHECK (auto_approve IN (0, 1)),
      enable_at TEXT,
      disable_at TEXT,
      button_enable_at TEXT,
      button_disable_at TEXT
    );
    CREATE TABLE IF NOT EXISTS meal_options (
      value TEXT PRIMARY KEY,
      label TEXT NOT NULL,
      position INTEGER NOT NULL,
      active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1))
    );
    CREATE TABLE IF NOT EXISTS rsvp_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      first_name_required INTEGER NOT NULL DEFAULT 1 CHECK (first_name_required IN (0, 1)),
      last_name_required INTEGER NOT NULL DEFAULT 0 CHECK (last_name_required IN (0, 1)),
      email_required INTEGER NOT NULL DEFAULT 0 CHECK (email_required IN (0, 1))
    );
    CREATE TABLE IF NOT EXISTS site_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      save_the_date INTEGER NOT NULL DEFAULT 1 CHECK (save_the_date IN (0, 1)),
      access_minutes INTEGER NOT NULL DEFAULT 1440 CHECK (access_minutes BETWEEN 1 AND 1440)
    );
    CREATE TABLE IF NOT EXISTS seating_tables (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      shape TEXT NOT NULL CHECK (shape IN ('round', 'rect')),
      seat_count INTEGER NOT NULL CHECK (seat_count BETWEEN 1 AND 20),
      x REAL NOT NULL,
      y REAL NOT NULL
    );
    CREATE TABLE IF NOT EXISTS seating_assignments (
      table_id INTEGER NOT NULL REFERENCES seating_tables(id) ON DELETE CASCADE,
      seat_index INTEGER NOT NULL,
      rsvp_id INTEGER NOT NULL,
      guest_index INTEGER NOT NULL,
      PRIMARY KEY (table_id, seat_index),
      UNIQUE (rsvp_id, guest_index)
    );
  `);
  const columns = database.prepare("PRAGMA table_info(game_settings)").all() as { name: string }[];
  if (!columns.some((column) => column.name === "enabled")) {
    database.exec(
      "ALTER TABLE game_settings ADD COLUMN enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1))",
    );
  }
  const galleryColumns = database.prepare("PRAGMA table_info(gallery_settings)").all() as { name: string }[];
  if (!galleryColumns.some((column) => column.name === "button_enabled")) {
    database.exec(
      "ALTER TABLE gallery_settings ADD COLUMN button_enabled INTEGER NOT NULL DEFAULT 1 CHECK (button_enabled IN (0, 1))",
    );
  }
  for (const column of ["enable_at", "disable_at", "button_enable_at", "button_disable_at"]) {
    if (!galleryColumns.some((entry) => entry.name === column)) {
      database.exec(`ALTER TABLE gallery_settings ADD COLUMN ${column} TEXT`);
    }
  }
  if (!galleryColumns.some((column) => column.name === "auto_approve")) {
    database.exec(
      "ALTER TABLE gallery_settings ADD COLUMN auto_approve INTEGER NOT NULL DEFAULT 0 CHECK (auto_approve IN (0, 1))",
    );
  }
  const rsvpColumns = database.prepare("PRAGMA table_info(rsvps)").all() as { name: string }[];
  if (!rsvpColumns.some((column) => column.name === "guest_flags")) {
    database.exec("ALTER TABLE rsvps ADD COLUMN guest_flags TEXT");
  }
  if (!rsvpColumns.some((column) => column.name === "events")) {
    database.exec("ALTER TABLE rsvps ADD COLUMN events TEXT");
  }
  const siteColumns = database.prepare("PRAGMA table_info(site_settings)").all() as { name: string }[];
  const hasAccessHours = siteColumns.some((column) => column.name === "access_hours");
  if (!siteColumns.some((column) => column.name === "access_minutes")) {
    database.exec(
      "ALTER TABLE site_settings ADD COLUMN access_minutes INTEGER NOT NULL DEFAULT 1440 CHECK (access_minutes BETWEEN 1 AND 525600)",
    );
  }
  if (hasAccessHours) {
    database.exec("UPDATE site_settings SET access_minutes = MIN(access_hours * 60, 1440)");
    database.exec("ALTER TABLE site_settings DROP COLUMN access_hours");
  }
  database.exec("UPDATE site_settings SET access_minutes = 1440 WHERE access_minutes > 1440");
  database
    .prepare(
      `INSERT INTO game_settings (id, prize_title, prize_text, goal_points)
       SELECT 1, 'Der Preis', 'Du hast genug Punkte für den Preis.', 10
       WHERE NOT EXISTS (SELECT 1 FROM game_settings WHERE id = 1)`,
    )
    .run();
  database
    .prepare(
      `INSERT INTO gallery_settings (id, enabled)
       SELECT 1, 1
       WHERE NOT EXISTS (SELECT 1 FROM gallery_settings WHERE id = 1)`,
    )
    .run();
  database
    .prepare(
      `INSERT INTO rsvp_settings (id, first_name_required, last_name_required, email_required)
       SELECT 1, 1, 0, 0
       WHERE NOT EXISTS (SELECT 1 FROM rsvp_settings WHERE id = 1)`,
    )
    .run();
  database
    .prepare(
      `INSERT INTO site_settings (id, save_the_date)
       SELECT 1, 1
       WHERE NOT EXISTS (SELECT 1 FROM site_settings WHERE id = 1)`,
    )
    .run();
  const mealCount = database.prepare("SELECT COUNT(*) AS count FROM meal_options").get() as { count: number };
  if (mealCount.count === 0) {
    const insertMeal = database.prepare(
      "INSERT INTO meal_options (value, label, position, active) VALUES (?, ?, ?, 1)",
    );
    DEFAULT_MEALS.forEach((meal, index) => insertMeal.run(meal.value, meal.label, index));
  }
}

export function getDb() {
  if (!globalForDb.__rsvpDb) {
    const dir = path.join(process.cwd(), "data");
    fs.mkdirSync(dir, { recursive: true });
    const database = new Database(path.join(dir, "rsvps.sqlite"));
    database.pragma("journal_mode = WAL");
    globalForDb.__rsvpDb = database;
  }

  const database = globalForDb.__rsvpDb;
  database.pragma("foreign_keys = ON");
  if (globalForDb.__schemaVersion !== SCHEMA_VERSION) {
    ensureSchema(database);
    globalForDb.__schemaVersion = SCHEMA_VERSION;
  }

  return database;
}

export function insertRsvp(rsvp: NewRsvp) {
  getDb()
    .prepare(
      `INSERT INTO rsvps
        (name, email, attending, guest_count, guest_names, meal, events, message, created_at)
       VALUES
        (@name, @email, @attending, @guestCount, @guestNames, @meal, @events, @message, @createdAt)`,
    )
    .run({
      name: rsvp.name,
      email: rsvp.email,
      attending: rsvp.attending ? 1 : 0,
      guestCount: rsvp.guestCount,
      guestNames: rsvp.guestNames,
      meal: rsvp.meal,
      events: rsvp.events,
      message: rsvp.message,
      createdAt: new Date().toISOString(),
    });
}

export function listRsvps() {
  return getDb()
    .prepare("SELECT * FROM rsvps ORDER BY datetime(created_at) DESC, id DESC")
    .all() as RsvpRow[];
}

export function summarize() {
  const rows = listRsvps();
  let yes = 0;
  let no = 0;
  let people = 0;
  let ceremony = 0;

  for (const row of rows) {
    const guests = managedGuests(row);
    if (guests.length === 0) {
      if (row.attending) yes += 1;
      else no += 1;
      continue;
    }

    const declined = guests.filter((guest) => !guest.attending).length;
    const coming = guests.length - declined;
    no += declined;
    people += coming;
    ceremony += guests.filter((guest) => guest.attending && guest.event === "both").length;
    if (coming > 0) yes += 1;
  }

  return { yes, no, people, ceremony };
}

function getRsvp(id: number) {
  return getDb().prepare("SELECT * FROM rsvps WHERE id = ?").get(id) as RsvpRow | undefined;
}

function mealValue(guests: ManagedGuest[]) {
  if (guests.length === 1) return guests[0].meal;
  return JSON.stringify(guests.map((guest) => guest.meal));
}

function eventValue(guests: ManagedGuest[]) {
  return JSON.stringify(guests.map((guest) => guest.event));
}

function dropSeatingForRsvp(rsvpId: number) {
  getDb().prepare("DELETE FROM seating_assignments WHERE rsvp_id = ?").run(rsvpId);
}

function dropDeclinedSeating(rsvpId: number, guests: ManagedGuest[]) {
  const drop = getDb().prepare("DELETE FROM seating_assignments WHERE rsvp_id = ? AND guest_index = ?");
  guests.forEach((guest, guestIndex) => {
    if (!guest.attending) drop.run(rsvpId, guestIndex);
  });
}

function shiftSeatingAfterGuestRemoved(rsvpId: number, removedIndex: number) {
  const database = getDb();
  database.prepare("DELETE FROM seating_assignments WHERE rsvp_id = ? AND guest_index = ?").run(rsvpId, removedIndex);
  database
    .prepare("UPDATE seating_assignments SET guest_index = -guest_index WHERE rsvp_id = ? AND guest_index > ?")
    .run(rsvpId, removedIndex);
  database
    .prepare(
      "UPDATE seating_assignments SET guest_index = -guest_index - 1 WHERE rsvp_id = ? AND guest_index < 0",
    )
    .run(rsvpId);
}

function writeAttendance(id: number, guests: ManagedGuest[]) {
  const coming = guests.filter((guest) => guest.attending).length;
  getDb()
    .prepare(
      `UPDATE rsvps
       SET guest_flags = @flags, guest_count = @guestCount, attending = @attending
       WHERE id = @id`,
    )
    .run({
      id,
      flags: JSON.stringify(guests.map((guest) => guest.attending)),
      guestCount: coming,
      attending: coming > 0 ? 1 : 0,
    });
  dropDeclinedSeating(id, guests);
}

function writeGuests(id: number, guests: ManagedGuest[]) {
  const coming = guests.filter((guest) => guest.attending).length;
  getDb()
    .prepare(
      `UPDATE rsvps
       SET guest_names = @guestNames, meal = @meal, events = @events, guest_flags = @flags,
           guest_count = @guestCount, attending = @attending
       WHERE id = @id`,
    )
    .run({
      id,
      guestNames: guests.map((guest) => guest.name).join("\n"),
      meal: mealValue(guests),
      events: eventValue(guests),
      flags: JSON.stringify(guests.map((guest) => guest.attending)),
      guestCount: coming,
      attending: coming > 0 ? 1 : 0,
    });
  dropDeclinedSeating(id, guests);
}

function deleteRsvpRow(id: number) {
  dropSeatingForRsvp(id);
  return getDb().prepare("DELETE FROM rsvps WHERE id = ?").run(id).changes > 0;
}

export function setGuestAttendance(id: number, index: number, attending: boolean) {
  const row = getRsvp(id);
  if (!row) return { ok: false as const, error: "Diese Antwort gibt es nicht mehr." };
  const guests = managedGuests(row);
  if (!Number.isInteger(index) || index < 0 || index >= guests.length) {
    return { ok: false as const, error: "Diesen Gast gibt es in der Antwort nicht." };
  }

  writeAttendance(
    id,
    guests.map((guest, guestIndex) => (guestIndex === index ? { ...guest, attending } : guest)),
  );
  return { ok: true as const };
}

export function setPartyAttendance(id: number, attending: boolean) {
  const row = getRsvp(id);
  if (!row) return { ok: false as const, error: "Diese Antwort gibt es nicht mehr." };
  const guests = managedGuests(row);
  if (guests.length === 0) {
    return { ok: false as const, error: "Für diese Antwort sind keine Gäste gespeichert." };
  }

  writeAttendance(
    id,
    guests.map((guest) => ({ ...guest, attending })),
  );
  return { ok: true as const };
}

export function removeGuest(id: number, index: number) {
  const row = getRsvp(id);
  if (!row) return { ok: false as const, error: "Diese Antwort gibt es nicht mehr." };
  const guests = managedGuests(row);
  if (!Number.isInteger(index) || index < 0 || index >= guests.length) {
    return { ok: false as const, error: "Diesen Gast gibt es in der Antwort nicht." };
  }

  const remaining = guests.filter((_, guestIndex) => guestIndex !== index);
  if (remaining.length === 0) {
    deleteRsvpRow(id);
    return { ok: true as const };
  }

  shiftSeatingAfterGuestRemoved(id, index);
  writeGuests(id, remaining);
  return { ok: true as const };
}

export function deleteRsvp(id: number) {
  if (!deleteRsvpRow(id)) {
    return { ok: false as const, error: "Diese Antwort gibt es nicht mehr." };
  }
  return { ok: true as const };
}

export function getRsvpFieldRules(): RsvpFieldRules {
  const row = getDb()
    .prepare(
      `SELECT first_name_required, last_name_required, email_required
       FROM rsvp_settings
       WHERE id = 1`,
    )
    .get() as
    | { first_name_required: number; last_name_required: number; email_required: number }
    | undefined;

  if (!row) return DEFAULT_RSVP_FIELDS;
  return {
    firstNameRequired: row.first_name_required === 1,
    lastNameRequired: row.last_name_required === 1,
    emailRequired: row.email_required === 1,
  };
}

export function saveRsvpFieldRules(fields: RsvpFieldRules) {
  getDb()
    .prepare(
      `INSERT INTO rsvp_settings (id, first_name_required, last_name_required, email_required)
       VALUES (1, @firstNameRequired, @lastNameRequired, @emailRequired)
       ON CONFLICT(id) DO UPDATE SET
         first_name_required = excluded.first_name_required,
         last_name_required = excluded.last_name_required,
         email_required = excluded.email_required`,
    )
    .run({
      firstNameRequired: fields.firstNameRequired ? 1 : 0,
      lastNameRequired: fields.lastNameRequired ? 1 : 0,
      emailRequired: fields.emailRequired ? 1 : 0,
    });
}
