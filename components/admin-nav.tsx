"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { adminTab, type AdminTab } from "@/lib/admin-tab";
import { ADMIN_NAV_KEY } from "@/lib/legal";

const areas: { href: string; id: AdminTab | "seating"; label: string }[] = [
  { href: "/admin", id: "rsvp", label: "Antworten" },
  { href: "/admin?bereich=photos", id: "photos", label: "Bilder" },
  { href: "/admin/sitzplan", id: "seating", label: "Sitzplan" },
  { href: "/admin?bereich=game", id: "game", label: "Spiel" },
  { href: "/admin?bereich=settings", id: "settings", label: "Einstellungen" },
  { href: "/admin?bereich=server", id: "server", label: "Server" },
];

export function AdminNav({
  pending = 0,
  children,
}: {
  pending?: number;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const bereich = useSearchParams().get("bereich") ?? "";
  const current =
    pathname === "/admin/sitzplan" || pathname.startsWith("/admin/sitzplan/")
      ? "seating"
      : pathname === "/admin"
        ? adminTab(bereich || undefined)
        : null;
  const [isOpen, setIsOpen] = useState(true);

  useEffect(() => {
    try {
      setIsOpen(localStorage.getItem(ADMIN_NAV_KEY) !== "1");
    } catch {
      setIsOpen(true);
    }
  }, []);

  function setOpen(next: boolean) {
    setIsOpen(next);
    try {
      localStorage.setItem(ADMIN_NAV_KEY, next ? "0" : "1");
    } catch {
      // The menu can still toggle for this view if the browser blocks storage.
    }
  }

  return (
    <>
      {/* Overlay for mobile */}
      {isOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/20 lg:hidden print:hidden"
          onClick={() => setOpen(false)}
          aria-hidden="true"
        />
      )}

      <div className="flex flex-col min-h-screen bg-linen print:block">
        {/* Top Header with Hamburger */}
        <header className="sticky top-0 z-50 bg-paper border-b border-line print:hidden">
          <div className="flex items-center justify-between px-4 py-3 sm:px-6">
            {/* Hamburger Button */}
            <button
              type="button"
              onClick={() => setOpen(!isOpen)}
              className="lg:hidden p-2 rounded-lg hover:bg-linen text-ink transition-colors"
              aria-label={isOpen ? "Menü schließen" : "Menü öffnen"}
              aria-expanded={isOpen}
            >
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>

            {/* Title */}
            <h1 className="font-serif text-xl text-bronze flex-1 text-center lg:text-left lg:ml-4">Admin</h1>

            {/* Spacer for alignment */}
            <div className="w-10 lg:hidden" />
          </div>
        </header>

        {/* Main Content Area */}
        <div className="flex flex-1">
          {/* Sidebar */}
          <aside
            className={`fixed top-16 left-0 bottom-0 z-40 w-64 bg-paper border-r border-line transition-transform duration-300 ease-in-out overflow-y-auto print:hidden ${
              isOpen ? "translate-x-0" : "-translate-x-full"
            } lg:static lg:top-0 lg:translate-x-0 lg:border-t-0`}
          >
            <nav aria-label="Bereiche" className="flex flex-col h-full p-4">
              {/* Navigation items */}
              <ul className="flex flex-col gap-2">
                {areas.map((area) => {
                  const selected = current === area.id;
                  const label = area.id === "photos" && pending > 0 ? `Bilder (${pending})` : area.label;
                  const className = `block w-full rounded-xl border px-4 py-2 text-left text-sm transition-colors ${
                    selected ? "border-wine bg-wine text-paper shadow-md" : "border-line bg-paper text-ink hover:border-wine hover:bg-cream"
                  }`;

                  return (
                    <li key={area.id}>
                      <Link href={area.href} aria-current={selected ? "page" : undefined} onClick={() => setOpen(false)} className={className}>
                        {label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </nav>
          </aside>

          {/* Main content */}
          <div className="flex-1 flex flex-col">
            <main className="flex-1 p-4 sm:p-6 print:p-0">{children}</main>
          </div>
        </div>
      </div>
    </>
  );
}
