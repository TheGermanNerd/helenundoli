"use client";

import { useEffect, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { adminTab, type AdminTab } from "@/lib/admin-tab";
import { AdminNav } from "@/components/admin-nav";
import { LogoutButton } from "@/components/logout-button";

export function AdminTabs({
  initialTab,
  pending,
  rsvp,
  photos,
  game,
  settings,
  server,
}: {
  initialTab: AdminTab;
  pending: number;
  rsvp: React.ReactNode;
  photos: React.ReactNode;
  game: React.ReactNode;
  settings: React.ReactNode;
  server: React.ReactNode;
}) {
  const [tab, setTab] = useState<AdminTab>(initialTab);
  const pathname = usePathname();
  const bereich = useSearchParams().get("bereich") ?? "";

  useEffect(() => {
    function onPopState() {
      const value = new URLSearchParams(window.location.search).get("bereich") ?? undefined;
      setTab(adminTab(value));
    }
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    if (pathname !== "/admin") return;
    setTab(adminTab(bereich || undefined));
  }, [pathname, bereich]);

  function select(next: AdminTab) {
    setTab(next);
    const query = next === "rsvp" ? "/admin" : `/admin?bereich=${next}`;
    window.history.replaceState(null, "", query);
  }
  const title =
    tab === "rsvp"
      ? "Antworten"
      : tab === "photos"
        ? "Bilder"
        : tab === "game"
          ? "Spiel"
          : tab === "settings"
            ? "Einstellungen"
            : "Server";
  const description =
    tab === "rsvp"
      ? "Mehrere Antworten derselben Person bleiben alle stehen. Einzelne Gäste könnt ihr absagen oder ganz löschen."
      : tab === "photos"
        ? "Freigegebene Bilder erscheinen auf der Bilder-Seite."
        : tab === "game"
          ? "Bis zu fünf Aufgaben. Punkte gibt es nur über den QR-Code der Aufgabe."
          : tab === "settings"
            ? "Die Save-the-Date-Karte, Bilder, der Foto-Button und das Spiel sind für Gäste nur sichtbar, solange sie eingeschaltet sind. Pflichtfelder und die Menüauswahl für die Zusagen legt ihr hier fest."
            : "Festplatte, Arbeitsspeicher und die Bilder auf diesem Server. Von hier aus könnt ihr den GitHub-Branch wählen und die Website aktualisieren.";

  return (
    <AdminNav current={tab} pending={pending} onSelect={select}>
      <div className="flex flex-col gap-4 print:hidden sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-serif text-4xl text-bronze sm:text-5xl">{title}</h1>
          <p className="mt-2 text-ink-soft">{description}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          {tab === "rsvp" ? (
            <a href="/api/admin/export" className="rounded-xl border border-wine px-4 py-2 text-sm text-wine hover:bg-wine hover:text-paper">
              Als CSV speichern
            </a>
          ) : null}
          <LogoutButton />
        </div>
      </div>

      <div className="mt-8">
        {tab === "rsvp" ? rsvp : tab === "photos" ? photos : tab === "game" ? game : tab === "settings" ? settings : server}
      </div>
    </AdminNav>
  );
}
