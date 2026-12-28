import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { hasAccess } from "@/lib/access";
import { autoApproveEnabled, galleryEnabled, uploadButtonEnabled } from "@/lib/photos";
import { AccessGate } from "@/components/access-gate";
import { PhotoUpload } from "@/components/photo-upload";
import { Stationery } from "@/components/ornaments";
import { LegalLinks } from "@/components/legal-links";

export const metadata: Metadata = {
  title: "Fotos teilen · Helen & Oliver",
  robots: { index: false, follow: false },
};

export default function FotosPage() {
  return (
    <Suspense
      fallback={
        <GuestFrame>
          <p className="text-center text-ink-soft">Die Seite wird geladen…</p>
        </GuestFrame>
      }
    >
      <FotosContent />
    </Suspense>
  );
}

async function FotosContent() {
  await connection();
  if (!uploadButtonEnabled()) notFound();
  if (!(await hasAccess())) return <AccessGate />;

  return (
    <GuestFrame>
      <PhotoUpload autoApprove={autoApproveEnabled()} galleryOpen={galleryEnabled()} />
    </GuestFrame>
  );
}

function GuestFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-full">
      <main className="px-4 py-8 sm:px-6">
        <Stationery className="mx-auto max-w-2xl">
          <div className="px-6 py-12 sm:px-10 sm:py-14">{children}</div>
        </Stationery>
      </main>
      <footer className="px-5 pb-12 text-center">
        <LegalLinks />
      </footer>
    </div>
  );
}
