import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { isAuthenticated } from "@/lib/auth";
import { listPhotos } from "@/lib/photos";
import { loadSeatingPlan } from "@/lib/seating";
import { AdminFrame } from "@/components/admin-frame";
import { AdminLogin } from "@/components/admin-login";
import { AdminSeating } from "@/components/admin-seating";

export const metadata: Metadata = {
  title: "Sitzplan · Helen & Oliver",
  robots: { index: false, follow: false },
};

export default function SeatingPage() {
  return (
    <Suspense
      fallback={
        <AdminFrame wide>
          <p className="text-ink-soft">Der Sitzplan wird geladen…</p>
        </AdminFrame>
      }
    >
      <SeatingContent />
    </Suspense>
  );
}

async function SeatingContent() {
  const signedIn = await isAuthenticated();
  if (!signedIn) {
    return (
      <AdminFrame>
        <AdminLogin title="Sitzplan" />
      </AdminFrame>
    );
  }

  await connection();
  const pending = listPhotos().filter((photo) => photo.status === "pending").length;

  return (
    <AdminFrame wide>
      <AdminSeating initialPlan={loadSeatingPlan()} pending={pending} />
    </AdminFrame>
  );
}
