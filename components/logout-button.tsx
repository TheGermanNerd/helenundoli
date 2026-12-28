"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function LogoutButton({
  label = "Abmelden",
  returnHome = false,
  className = "rounded-xl border border-wine px-4 py-2 text-sm text-wine hover:bg-wine hover:text-paper disabled:opacity-60",
}: {
  label?: string;
  returnHome?: boolean;
  className?: string;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  return (
    <button
      type="button"
      disabled={pending}
      onClick={async () => {
        setPending(true);
        await fetch("/api/admin/logout", { method: "POST" });
        if (returnHome) {
          router.push("/");
          router.refresh();
        } else router.refresh();
        setPending(false);
      }}
      className={className}
    >
      {pending ? "Wird abgemeldet…" : label}
    </button>
  );
}
