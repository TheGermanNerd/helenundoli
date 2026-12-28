"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { adminTab, type AdminTab } from "@/lib/admin-tab";
import { ADMIN_NAV_KEY } from "@/lib/legal";
import { LegalLinks } from "@/components/legal-links";
import { LogoutButton } from "@/components/logout-button";

const adminLinks: { href: string; id: AdminTab | "seating"; label: string }[] = [
  { href: "/admin", id: "rsvp", label: "Antworten" },
  { href: "/admin?bereich=photos", id: "photos", label: "Bilder" },
  { href: "/admin/sitzplan", id: "seating", label: "Sitzplan" },
  { href: "/admin?bereich=game", id: "game", label: "Spiel" },
  { href: "/admin?bereich=settings", id: "settings", label: "Einstellungen" },
  { href: "/admin?bereich=server", id: "server", label: "Server" },
];

export type PublicLink = { href: string; label: string };

export function SideMenu({
  publicLinks,
  pending = 0,
  signedIn = false,
  children,
}: {
  publicLinks: PublicLink[];
  pending?: number;
  signedIn?: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const bereich = useSearchParams().get("bereich") ?? "";
  const [hash, setHash] = useState("");
  const [isOpen, setIsOpen] = useState(true);
  const admin = pathname === "/admin" || pathname.startsWith("/admin/");
  const current = !admin
    ? null
    : pathname === "/admin/sitzplan" || pathname.startsWith("/admin/sitzplan/")
      ? "seating"
      : adminTab(bereich || undefined);

  useEffect(() => {
    function readHash() {
      setHash(window.location.hash);
    }
    readHash();
    window.addEventListener("hashchange", readHash);
    return () => window.removeEventListener("hashchange", readHash);
  }, [pathname]);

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

  const showAdminLinks = admin && signedIn;
  const items = showAdminLinks
    ? adminLinks.map((link) => ({
        href: link.href,
        label: link.id === "photos" && pending > 0 ? `Bilder (${pending})` : link.label,
        selected: current === link.id,
      }))
    : admin
      ? []
      : publicLinks.map((link) => ({
          href: link.href,
          label: link.label,
          selected: linkIsCurrent(link.href, pathname, hash),
        }));

  return (
    <>
      {isOpen ? (
        <div
          className="fixed inset-0 z-30 bg-black/20 lg:hidden print:hidden"
          onClick={() => setOpen(false)}
          aria-hidden="true"
        />
      ) : null}

      <div className="flex min-h-screen flex-col bg-linen print:block">
        <header className="sticky top-0 z-50 border-b border-line bg-paper print:hidden">
          <div className="flex items-center justify-between px-4 py-3 sm:px-6">
            <button
              type="button"
              onClick={() => setOpen(!isOpen)}
              className="rounded-lg p-2 text-ink transition-colors hover:bg-linen"
              aria-label={isOpen ? "Menü schließen" : "Menü öffnen"}
              aria-expanded={isOpen}
            >
              <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
            <p className={`flex-1 text-center text-bronze lg:ml-4 lg:text-left ${admin ? "font-serif text-xl" : "font-script text-3xl leading-none"}`}>
              {admin ? "Admin" : "Helen & Oliver"}
            </p>
            <div className="w-10" aria-hidden="true" />
          </div>
        </header>

        <div className="flex flex-1">
          <aside
            className={`fixed bottom-0 left-0 top-16 z-50 flex w-64 flex-col overflow-hidden border-r border-line bg-paper transition-transform duration-300 ease-in-out print:hidden ${
              isOpen ? "translate-x-0" : "-translate-x-full"
            }`}
          >
            {items.length > 0 ? (
              <nav aria-label={showAdminLinks ? "Bereiche" : "Abschnitte"} className="min-h-0 flex-1 overflow-y-auto p-4">
                <ul className="flex flex-col gap-2">
                  {items.map((item) => (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        aria-current={item.selected ? "page" : undefined}
                        onClick={showAdminLinks ? undefined : () => setOpen(false)}
                        className={`block w-full rounded-xl border px-4 py-2 text-left text-sm transition-colors ${
                          item.selected
                            ? "border-wine bg-wine text-paper shadow-md"
                            : "border-line bg-paper text-ink hover:border-wine hover:bg-cream"
                        }`}
                      >
                        {item.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
            ) : (
              <div className="min-h-0 flex-1" />
            )}
            <div className="shrink-0 px-4 pb-3">
              {signedIn ? (
                <LogoutButton
                  label="Logoff"
                  returnHome
                  className="w-full rounded-full bg-wine px-4 py-2 text-sm text-paper hover:bg-wine-deep disabled:opacity-60"
                />
              ) : (
                <Link
                  href="/admin"
                  onClick={() => setOpen(false)}
                  className="block w-full rounded-full bg-wine px-4 py-2 text-center text-sm text-paper hover:bg-wine-deep"
                >
                  Admin
                </Link>
              )}
            </div>
            <LegalLinks
              className="shrink-0 border-t border-line px-4 py-4"
              onNavigate={() => setOpen(false)}
            />
          </aside>
          <div className={`flex min-w-0 flex-1 flex-col print:pl-0 ${isOpen ? "lg:pl-64" : ""}`}>
            <main className="flex-1 p-4 sm:p-6 print:p-0">{children}</main>
          </div>
        </div>
      </div>
    </>
  );
}

function linkIsCurrent(href: string, pathname: string, hash: string) {
  const [path, fragment] = href.split("#");
  if (fragment) return pathname === path && hash === `#${fragment}`;
  return pathname === path || (path !== "/" && pathname.startsWith(`${path}/`));
}
