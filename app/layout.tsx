import { Suspense } from "react";
import type { Metadata, Viewport } from "next";
import { Cormorant_Garamond, Great_Vibes, Source_Sans_3 } from "next/font/google";
import { connection } from "next/server";
import { SideMenu, type PublicLink } from "@/components/side-menu";
import { CookieNotice } from "@/components/cookie-notice";
import { SaveTheDate } from "@/components/save-the-date";
import { isAuthenticated } from "@/lib/auth";
import { getSettings } from "@/lib/game";
import { galleryEnabled, listPhotos } from "@/lib/photos";
import { saveTheDateEnabled } from "@/lib/site-settings";
import "./globals.css";

const script = Great_Vibes({
  variable: "--font-great-vibes",
  subsets: ["latin"],
  weight: "400",
});

const serif = Cormorant_Garamond({
  variable: "--font-cormorant",
  subsets: ["latin", "latin-ext"],
  weight: ["500", "600", "700"],
});

const sans = Source_Sans_3({
  variable: "--font-source-sans",
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  title: "Helen & Oliver",
  description: "Wir heiraten. Hier findet ihr Datum, Ort und Ablauf und könnt uns zusagen.",
};

export const viewport: Viewport = {
  themeColor: "#e6d5c3",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="de" className={`${serif.variable} ${sans.variable} ${script.variable} h-full antialiased`}>
      <body className="min-h-full bg-linen font-sans text-ink">
        <Suspense fallback={<p className="p-6 text-ink-soft">Die Seite wird geladen…</p>}>
          <SiteMenu>{children}</SiteMenu>
        </Suspense>
        <CookieNotice />
        <Suspense fallback={null}>
          <SaveTheDateGate />
        </Suspense>
      </body>
    </html>
  );
}

const publicBase: PublicLink[] = [
  { href: "/#willkommen", label: "Willkommen" },
  { href: "/#feier", label: "Feier" },
  { href: "/#ablauf", label: "Ablauf" },
  { href: "/#zusagen", label: "Zusagen" },
  { href: "/#fragen", label: "Fragen" },
  { href: "/bilder", label: "Bilder" },
];

async function SiteMenu({ children }: { children: React.ReactNode }) {
  await connection();
  const signedIn = await isAuthenticated();
  let pending = 0;
  let links = publicBase.filter((link) => link.href !== "/bilder");
  try {
    if (galleryEnabled()) links = publicBase;
    if (getSettings().enabled) links = [...links, { href: "/spiel", label: "Spiel" }];
    pending = listPhotos().filter((photo) => photo.status === "pending").length;
  } catch {
    pending = 0;
  }
  return (
    <SideMenu publicLinks={links} pending={pending} signedIn={signedIn}>
      {children}
    </SideMenu>
  );
}

async function SaveTheDateGate() {
  await connection();
  if (!saveTheDateEnabled()) return null;
  return <SaveTheDate />;
}
