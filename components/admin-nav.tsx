"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ADMIN_NAV_KEY } from "@/lib/legal";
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
  children,
}: {
  current: AdminTab | "seating";
  pending: number;
  onSelect?: (tab: AdminTab) => void;
  children: React.ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem(ADMIN_NAV_KEY) === "1");
    } catch {
      setCollapsed(false);
    }
  }, []);

  function toggle() {
    setCollapsed((value) => {
      const next = !value;
      try {
        localStorage.setItem(ADMIN_NAV_KEY, next ? "1" : "0");
      } catch {
        // The menu can still collapse for this view if the browser blocks storage.
      }
      return next;
    });
  }

  return (
    <div className="relative flex items-start gap-4 print:block sm:gap-6">
      <aside className={`sticky top-20 z-20 shrink-0 print:hidden ${collapsed ? "" : "max-sm:absolute max-sm:top-0 max-sm:left-0"}`}>
        <nav
          aria-label="Bereiche"
          className={`flex flex-col gap-2 ${collapsed ? "w-auto" : "w-52 max-sm:rounded-xl max-sm:bg-linen/95 max-sm:p-2 max-sm:shadow-md"}`}
        >
          <button
            type="button"
            aria-expanded={!collapsed}
            aria-controls="admin-bereich-nav"
            onClick={toggle}
            className="rounded-xl border border-line bg-paper px-4 py-2 text-left text-sm text-ink hover:border-wine"
          >
            {collapsed ? "Menü" : "Ausblenden"}
          </button>
          <ul id="admin-bereich-nav" className={collapsed ? "hidden" : "flex flex-col gap-2"}>
            {areas.map((area) => {
              const selected = current === area.id;
              const label = area.id === "photos" && pending > 0 ? `Bilder (${pending})` : area.label;
              const className = `block w-full rounded-xl border px-4 py-2 text-left text-sm ${
                selected ? "border-wine bg-wine text-paper" : "border-line bg-paper text-ink hover:border-wine"
              }`;

              if (area.id !== "seating" && onSelect && current !== "seating") {
                const tab = area.id;
                return (
                  <li key={area.id}>
                    <button type="button" aria-current={selected ? "page" : undefined} onClick={() => onSelect(tab)} className={className}>
                      {label}
                    </button>
                  </li>
                );
              }

              return (
                <li key={area.id}>
                  <Link href={area.href} aria-current={selected ? "page" : undefined} className={className}>
                    {label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </aside>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
