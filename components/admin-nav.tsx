import Link from "next/link";
import type { AdminTab } from "@/lib/admin-tab";

const areas: { href: string; id: AdminTab | "seating"; label: string }[] = [
  { href: "/admin", id: "rsvp", label: "Antworten" },
  { href: "/admin?bereich=photos", id: "photos", label: "Bilder" },
  { href: "/admin/sitzplan", id: "seating", label: "Sitzplan" },
  { href: "/admin?bereich=game", id: "game", label: "Spiel" },
  { href: "/admin?bereich=settings", id: "settings", label: "Einstellungen" },
  { href: "/admin?bereich=server", id: "server", label: "Server" },
];

export function AdminNav({
  current,
  pending,
  onSelect,
}: {
  current: AdminTab | "seating";
  pending: number;
  onSelect?: (tab: AdminTab) => void;
}) {
  return (
    <div className="mt-6 flex flex-wrap gap-2 print:hidden" role="tablist" aria-label="Bereiche">
      {areas.map((area) => {
        const selected = current === area.id;
        const label = area.id === "photos" && pending > 0 ? `Bilder (${pending})` : area.label;
        const className = `rounded-xl border px-4 py-2 text-sm ${
          selected ? "border-wine bg-wine text-paper" : "border-line bg-paper text-ink hover:border-wine"
        }`;

        if (area.id !== "seating" && onSelect && current !== "seating") {
          const tab = area.id;
          return (
            <button
              key={area.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => onSelect(tab)}
              className={className}
            >
              {label}
            </button>
          );
        }

        return (
          <Link
            key={area.id}
            href={area.href}
            role="tab"
            aria-selected={selected}
            className={className}
          >
            {label}
          </Link>
        );
      })}
    </div>
  );
}
