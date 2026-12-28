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
  const [isOpen, setIsOpen] = useState(true);

  useEffect(() => {
    try {
      setIsOpen(localStorage.getItem(ADMIN_NAV_KEY) !== "1");
    } catch {
      setIsOpen(true);
    }
  }, []);

  function toggle() {
    setIsOpen((value) => {
      const next = !value;
      try {
        localStorage.setItem(ADMIN_NAV_KEY, next ? "0" : "1");
      } catch {
        // The menu can still toggle for this view if the browser blocks storage.
      }
      return next;
    });
  }

  return (
    <>
      {/* Overlay for mobile */}
      {isOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/20 lg:hidden print:hidden"
          onClick={() => setIsOpen(false)}
          aria-hidden="true"
        />
      )}

      <div className="flex min-h-screen bg-linen print:block">
        {/* Sidebar */}
        <aside
          className={`fixed top-0 left-0 h-screen z-40 w-64 bg-paper border-r border-line transition-transform duration-300 ease-in-out print:hidden ${
            isOpen ? "translate-x-0" : "-translate-x-full"
          } lg:static lg:translate-x-0 lg:h-auto`}
        >
        <nav aria-label="Bereiche" className="flex flex-col h-full">
          {/* Header with close button */}
          <div className="flex items-center justify-between p-4 border-b border-line lg:border-0">
            <h2 className="font-serif text-lg text-bronze">Admin</h2>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="lg:hidden p-2 rounded-lg hover:bg-linen text-ink"
              aria-label="Menü schließen"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          {/* Navigation items */}
          <ul className="flex flex-col gap-2 p-4 overflow-y-auto flex-1">
            {areas.map((area) => {
              const selected = current === area.id;
              const label = area.id === "photos" && pending > 0 ? `Bilder (${pending})` : area.label;
              const className = `block w-full rounded-xl border px-4 py-2 text-left text-sm transition-colors ${
                selected ? "border-wine bg-wine text-paper shadow-md" : "border-line bg-paper text-ink hover:border-wine hover:bg-cream"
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

        {/* Main content */}
        <div className="flex-1 flex flex-col print:block">
          <main className="flex-1 p-4 sm:p-6 print:p-0">{children}</main>
        </div>
      </div>

      {/* Toggle button - outside main layout */}
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className={`fixed bottom-6 left-6 z-50 lg:hidden p-3 rounded-full bg-wine text-paper shadow-lg hover:bg-wine-deep transition-opacity duration-300 ${
          isOpen ? "opacity-0 pointer-events-none" : "opacity-100 pointer-events-auto"
        } print:hidden`}
        aria-label="Menü öffnen"
        aria-expanded={isOpen}
      >
        <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
        </svg>
      </button>
    </>
  );
}
