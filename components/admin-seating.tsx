"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AdminNav } from "@/components/admin-nav";
import { LogoutButton } from "@/components/logout-button";
import { LoadingSpinner } from "@/components/loading-spinner";
import { EmptyState } from "@/components/empty-state";
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  SEAT_COUNT_MAX,
  SEAT_COUNT_MIN,
  TABLE_NAME_LIMIT,
  type SeatingGuest,
  type SeatingPlan,
  type SeatingTable,
  type TableShape,
} from "@/lib/seating-types";

const TABLE_SIZE = 168;
const SEAT_SIZE = 64;
const FRAME = 300;

type SaveBody =
  | { action: "addTable"; shape: TableShape }
  | { action: "updateTable"; id: number; name?: string; seatCount?: number; x?: number; y?: number }
  | { action: "deleteTable"; id: number }
  | { action: "assign"; tableId: number; seatIndex: number; rsvpId: number; guestIndex: number }
  | { action: "unassign"; rsvpId: number; guestIndex: number };

type DragState =
  | {
      kind: "table";
      id: number;
      pointerId: number;
      offsetX: number;
      offsetY: number;
      startX: number;
      startY: number;
      moved: boolean;
    }
  | {
      kind: "guest";
      pointerId: number;
      guest: SeatingGuest;
      x: number;
      y: number;
    };

function guestKey(guest: Pick<SeatingGuest, "rsvpId" | "guestIndex">) {
  return `${guest.rsvpId}:${guest.guestIndex}`;
}

function matchesQuery(guest: SeatingGuest, query: string) {
  const needle = query.trim().toLocaleLowerCase("de");
  if (!needle) return true;
  return `${guest.name}\n${guest.partyName}`.toLocaleLowerCase("de").includes(needle);
}

function seatOffset(shape: TableShape, index: number, count: number) {
  if (shape === "round") {
    const angle = (index / count) * Math.PI * 2 - Math.PI / 2;
    const radius = TABLE_SIZE / 2 + 38;
    return {
      x: FRAME / 2 + Math.cos(angle) * radius - SEAT_SIZE / 2,
      y: FRAME / 2 + Math.sin(angle) * radius - SEAT_SIZE / 2,
    };
  }

  const width = TABLE_SIZE + 24;
  const height = TABLE_SIZE * 0.62;
  const left = (FRAME - width) / 2;
  const top = (FRAME - height) / 2;
  const longSide = Math.max(1, Math.round(count * 0.375));
  const topCount = Math.min(longSide, count);
  const bottomCount = Math.min(longSide, Math.max(0, count - topCount));
  const remaining = count - topCount - bottomCount;
  const rightCount = Math.ceil(remaining / 2);
  const leftCount = remaining - rightCount;

  function along(start: number, length: number, slots: number, slot: number) {
    if (slots <= 1) return start + length / 2;
    return start + ((slot + 0.5) * length) / slots;
  }

  let cx = FRAME / 2;
  let cy = FRAME / 2;
  if (index < topCount) {
    cx = along(left, width, topCount, index);
    cy = top - SEAT_SIZE / 2 - 8;
  } else if (index < topCount + rightCount) {
    cx = left + width + SEAT_SIZE / 2 + 8;
    cy = along(top, height, rightCount, index - topCount);
  } else if (index < topCount + rightCount + bottomCount) {
    const slot = index - topCount - rightCount;
    cx = along(left, width, bottomCount, bottomCount - 1 - slot);
    cy = top + height + SEAT_SIZE / 2 + 8;
  } else {
    const slot = index - topCount - rightCount - bottomCount;
    cx = left - SEAT_SIZE / 2 - 8;
    cy = along(top, height, leftCount, leftCount - 1 - slot);
  }

  return { x: cx - SEAT_SIZE / 2, y: cy - SEAT_SIZE / 2 };
}

function canvasPoint(canvas: HTMLDivElement | null, event: React.PointerEvent | PointerEvent) {
  if (!canvas) return { x: 0, y: 0 };
  const rect = canvas.getBoundingClientRect();
  return {
    x: event.clientX - rect.left + canvas.scrollLeft,
    y: event.clientY - rect.top + canvas.scrollTop,
  };
}

export function AdminSeating({ initialPlan, pending }: { initialPlan: SeatingPlan; pending: number }) {
  const canvasRef = useRef<HTMLDivElement>(null);
  const [plan, setPlan] = useState(initialPlan);
  const [selectedId, setSelectedId] = useState<number | null>(initialPlan.tables[0]?.id ?? null);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState<DragState | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const planRef = useRef(plan);
  const selectedIdRef = useRef(selectedId);
  const saveRef = useRef<(body: SaveBody) => Promise<boolean>>(async () => false);

  const selected = plan.tables.find((table) => table.id === selectedId) ?? null;
  const visibleGuests = useMemo(
    () => plan.unseated.filter((guest) => matchesQuery(guest, query)),
    [plan.unseated, query],
  );

  function setDragState(next: DragState | null) {
    dragRef.current = next;
    setDrag(next);
  }

  async function save(body: SaveBody) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/admin/seating", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await response.json().catch(() => null)) as { error?: string; plan?: SeatingPlan } | null;
      if (!response.ok || !data?.plan) {
        setError(data?.error ?? "Das hat nicht geklappt.");
        return false;
      }
      setPlan(data.plan);
      if (body.action === "deleteTable" && selectedIdRef.current === body.id) {
        setSelectedId(data.plan.tables[0]?.id ?? null);
      }
      if (body.action === "addTable") {
        setSelectedId(data.plan.tables.at(-1)?.id ?? null);
      }
      return true;
    } catch {
      setError("Die Verbindung hat nicht geklappt. Bitte versucht es noch einmal.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    planRef.current = plan;
    selectedIdRef.current = selectedId;
    saveRef.current = save;
  });

  useEffect(() => {
    function onMove(event: PointerEvent) {
      const current = dragRef.current;
      if (!current || current.pointerId !== event.pointerId) return;
      if (current.kind === "table") {
        const point = canvasPoint(canvasRef.current, event);
        const x = Math.max(0, Math.min(CANVAS_WIDTH - FRAME, point.x - current.offsetX));
        const y = Math.max(0, Math.min(CANVAS_HEIGHT - FRAME, point.y - current.offsetY));
        const moved = current.moved || Math.hypot(x - current.startX, y - current.startY) > 3;
        setDragState({ ...current, moved });
        setPlan((existing) => ({
          ...existing,
          tables: existing.tables.map((table) => (table.id === current.id ? { ...table, x, y } : table)),
        }));
        return;
      }
      setDragState({ ...current, x: event.clientX, y: event.clientY });
    }

    async function onUp(event: PointerEvent) {
      const current = dragRef.current;
      if (!current || current.pointerId !== event.pointerId) return;
      setDragState(null);

      if (current.kind === "table") {
        const table = planRef.current.tables.find((entry) => entry.id === current.id);
        if (table && current.moved) {
          await saveRef.current({ action: "updateTable", id: table.id, x: table.x, y: table.y });
        }
        return;
      }

      const drop = document.elementFromPoint(event.clientX, event.clientY) as HTMLElement | null;
      const seat = drop?.closest("[data-seat]") as HTMLElement | null;
      if (seat) {
        const tableId = Number(seat.dataset.tableId);
        const seatIndex = Number(seat.dataset.seatIndex);
        if (Number.isInteger(tableId) && Number.isInteger(seatIndex)) {
          await saveRef.current({
            action: "assign",
            tableId,
            seatIndex,
            rsvpId: current.guest.rsvpId,
            guestIndex: current.guest.guestIndex,
          });
        }
        return;
      }

      if (drop?.closest("[data-unseated]")) {
        await saveRef.current({
          action: "unassign",
          rsvpId: current.guest.rsvpId,
          guestIndex: current.guest.guestIndex,
        });
      }
    }

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, []);


  function onTablePointerDown(event: React.PointerEvent<HTMLDivElement>, table: SeatingTable) {
    if (event.button !== 0) return;
    const target = event.target as HTMLElement;
    if (target.closest("[data-seat]")) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const point = canvasPoint(canvasRef.current, event);
    setSelectedId(table.id);
    setDragState({
      kind: "table",
      id: table.id,
      pointerId: event.pointerId,
      offsetX: point.x - table.x,
      offsetY: point.y - table.y,
      startX: table.x,
      startY: table.y,
      moved: false,
    });
  }

  function onGuestPointerDown(event: React.PointerEvent<HTMLElement>, guest: SeatingGuest) {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragState({
      kind: "guest",
      pointerId: event.pointerId,
      guest,
      x: event.clientX,
      y: event.clientY,
    });
  }

  return (
    <AdminNav current="seating" pending={pending}>
      <div className="flex flex-col gap-4 print:hidden sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-serif text-4xl text-bronze sm:text-5xl">Sitzplan</h1>
          <p className="mt-2 text-ink-soft">
            Tische frei auf dem Plan verschieben und Gäste mit Zusage auf einen Platz ziehen.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => window.print()}
            className="rounded-xl border border-wine px-4 py-2 text-sm text-wine hover:bg-wine hover:text-paper"
          >
            Plan drucken
          </button>
          <LogoutButton />
        </div>
      </div>

      {error ? (
        <div role="alert" className="mt-4 flex items-center gap-3 rounded-xl border border-wine/40 bg-wine/8 px-4 py-3 text-wine print:hidden">
          <span className="text-lg">⚠️</span>
          <p>{error}</p>
        </div>
      ) : null}

      <div className="mt-6 flex flex-wrap gap-2 print:hidden">
        <button
          type="button"
          disabled={busy}
          onClick={() => save({ action: "addTable", shape: "round" })}
          className="inline-flex items-center gap-2 rounded-xl border border-wine bg-wine px-4 py-2 text-sm text-paper hover:bg-wine-deep disabled:opacity-60"
        >
          {busy && <LoadingSpinner size="sm" />}
          Runder Tisch
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => save({ action: "addTable", shape: "rect" })}
          className="inline-flex items-center gap-2 rounded-xl border border-wine px-4 py-2 text-sm text-wine hover:bg-wine hover:text-paper disabled:opacity-60"
        >
          {busy && <LoadingSpinner size="sm" />}
          Eckiger Tisch
        </button>
      </div>

      {selected ? (
        <TableEditor
          key={selected.id}
          table={selected}
          busy={busy}
          onSave={(patch) => save({ action: "updateTable", id: selected.id, ...patch })}
          onDelete={() => {
            if (!window.confirm(`${selected.name} wirklich löschen? Die Gäste kommen zurück in die Liste.`)) return;
            void save({ action: "deleteTable", id: selected.id });
          }}
        />
      ) : null}

      <div className="mt-6 flex flex-col gap-4 lg:grid lg:grid-cols-[16rem_minmax(0,1fr)]">
        <aside data-unseated className="order-2 border border-line bg-paper p-4 print:hidden lg:order-1">
          <h2 className="font-serif text-2xl text-bronze">Ohne Platz</h2>
          <p className="mt-1 text-sm text-ink-soft">
            {plan.unseated.length === 0 ? "Alle Gäste mit Zusage sitzen." : `${plan.unseated.length} Gäste noch ohne Platz.`}
          </p>
          <label htmlFor="seating-search" className="sr-only">
            Gäste suchen
          </label>
          <input
            id="seating-search"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Gäste suchen"
            autoComplete="off"
            className="mt-3 w-full rounded-xl border border-line bg-cream px-3 py-2 text-sm text-ink placeholder:text-ink-soft"
          />
          {visibleGuests.length === 0 ? (
            <p className="mt-4 text-sm text-ink-soft">
              {plan.unseated.length === 0 ? "Keine offenen Plätze in der Liste." : "Keine passenden Gäste."}
            </p>
          ) : (
            <ul className="mt-3 max-h-[36rem] space-y-2 overflow-y-auto">
              {visibleGuests.map((guest) => (
                <li key={guestKey(guest)}>
                  <button
                    type="button"
                    onPointerDown={(event) => onGuestPointerDown(event, guest)}
                    className="w-full cursor-grab rounded-xl border border-line bg-cream px-3 py-2 text-left text-sm text-ink active:cursor-grabbing"
                  >
                    <span className="block truncate">{guest.name}</span>
                    {guest.partyName !== guest.name ? (
                      <span className="block truncate text-xs text-ink-soft">{guest.partyName}</span>
                    ) : null}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </aside>

        <div
          ref={canvasRef}
          className="order-1 relative overflow-auto border border-line bg-cream print:overflow-visible print:border-0 lg:order-2 lg:min-h-[600px]"
        >
          <p className="hidden px-4 pt-4 text-center font-script text-4xl text-bronze print:block">Helen & Oliver</p>
          <div
            className={plan.tables.length === 0 ? "relative flex items-center justify-center" : "relative"}
            style={{ width: CANVAS_WIDTH, height: CANVAS_HEIGHT, minHeight: "600px" }}
          >
            {plan.tables.length === 0 ? (
              <div className="print:hidden">
                <EmptyState
                  icon="🪑"
                  title="Noch keine Tische"
                  description="Fügen Sie über die Schaltflächen oben einen runden oder eckigen Tisch hinzu, um zu beginnen."
                />
              </div>
            ) : null}
            {plan.tables.length > 0 ? plan.tables.map((table) => (
              <TableCard
                key={table.id}
                table={table}
                selected={table.id === selectedId}
                draggingGuest={drag?.kind === "guest" ? guestKey(drag.guest) : null}
                onSelect={() => setSelectedId(table.id)}
                onTablePointerDown={onTablePointerDown}
                onGuestPointerDown={onGuestPointerDown}
              />
            )) : null}
          </div>
        </div>
      </div>

      {drag?.kind === "guest" ? (
        <div
          className="pointer-events-none fixed z-50 rounded-xl border border-wine bg-paper px-3 py-2 text-sm text-ink shadow-lg"
          style={{ left: drag.x + 12, top: drag.y + 12 }}
        >
          {drag.guest.name}
        </div>
      ) : null}
    </AdminNav>
  );
}

function TableEditor({
  table,
  busy,
  onSave,
  onDelete,
}: {
  table: SeatingTable;
  busy: boolean;
  onSave: (patch: { name?: string; seatCount?: number }) => Promise<boolean>;
  onDelete: () => void;
}) {
  const [name, setName] = useState(table.name);
  const [seatCount, setSeatCount] = useState(String(table.seatCount));

  return (
    <form
      key={table.id}
      className="mt-4 flex flex-col gap-3 border border-line bg-paper p-4 print:hidden sm:flex-row sm:items-end"
      onSubmit={(event) => {
        event.preventDefault();
        void onSave({ name, seatCount: Number(seatCount) });
      }}
    >
      <label className="block min-w-0 flex-1 text-sm">
        Tischname
        <input
          value={name}
          maxLength={TABLE_NAME_LIMIT}
          onChange={(event) => setName(event.target.value)}
          className="mt-2 w-full rounded-xl border border-line bg-cream px-3 py-2.5 text-ink"
        />
      </label>
      <label className="block text-sm sm:w-32">
        Plätze
        <input
          type="number"
          min={SEAT_COUNT_MIN}
          max={SEAT_COUNT_MAX}
          value={seatCount}
          onChange={(event) => setSeatCount(event.target.value)}
          className="mt-2 w-full rounded-xl border border-line bg-cream px-3 py-2.5 text-ink"
        />
      </label>
      <button
        type="submit"
        disabled={busy}
        className="rounded-xl border border-wine bg-wine px-4 py-2 text-sm text-paper hover:bg-wine-deep disabled:opacity-60"
      >
        Tisch speichern
      </button>
      <button
        type="button"
        disabled={busy}
        onClick={onDelete}
        className="rounded-xl border border-wine px-4 py-2 text-sm text-wine hover:bg-wine hover:text-paper disabled:opacity-60"
      >
        Tisch löschen
      </button>
    </form>
  );
}

function TableCard({
  table,
  selected,
  draggingGuest,
  onSelect,
  onTablePointerDown,
  onGuestPointerDown,
}: {
  table: SeatingTable;
  selected: boolean;
  draggingGuest: string | null;
  onSelect: () => void;
  onTablePointerDown: (event: React.PointerEvent<HTMLDivElement>, table: SeatingTable) => void;
  onGuestPointerDown: (event: React.PointerEvent<HTMLElement>, guest: SeatingGuest) => void;
}) {
  return (
    <div
      className={`absolute touch-none ${selected ? "z-10" : "z-0"}`}
      style={{ left: table.x, top: table.y, width: FRAME, height: FRAME }}
      onPointerDown={(event) => onTablePointerDown(event, table)}
      onClick={onSelect}
    >
      <div
        className={`absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center justify-center border bg-paper text-center shadow-sm ${
          table.shape === "round" ? "rounded-full" : "rounded-2xl"
        } ${selected ? "border-wine" : "border-gold"}`}
        style={{
          width: table.shape === "round" ? TABLE_SIZE : TABLE_SIZE + 24,
          height: table.shape === "round" ? TABLE_SIZE : TABLE_SIZE * 0.62,
        }}
      >
        <div className="px-3">
          <p className="font-serif text-xl text-bronze">{table.name}</p>
          <p className="text-xs text-ink-soft">
            {table.seats.filter((seat) => seat.guest).length}/{table.seatCount}
          </p>
        </div>
      </div>
      {table.seats.map((seat) => {
        const offset = seatOffset(table.shape, seat.index, table.seatCount);
        const occupied = seat.guest;
        return (
          <div
            key={seat.index}
            data-seat
            data-table-id={table.id}
            data-seat-index={seat.index}
            className={`absolute flex items-center justify-center rounded-full border px-1 text-center text-[0.65rem] leading-tight ${
              occupied ? "border-wine bg-paper text-ink" : "border-dashed border-line bg-linen text-ink-soft"
            } ${occupied && draggingGuest === guestKey(occupied) ? "opacity-40" : ""}`}
            style={{ left: offset.x, top: offset.y, width: SEAT_SIZE, height: SEAT_SIZE }}
            onPointerDown={(event) => {
              if (!occupied) return;
              event.stopPropagation();
              onGuestPointerDown(event, occupied);
            }}
          >
            {occupied ? occupied.name : seat.index + 1}
          </div>
        );
      })}
    </div>
  );
}
