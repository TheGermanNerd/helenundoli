import Link from "next/link";
import { connection } from "next/server";
import { uploadButtonEnabled } from "@/lib/photos";

export async function SiteHeader() {
  await connection();
  if (!uploadButtonEnabled()) return null;

  return (
    <div className="px-5 pt-8 text-center">
      <Link
        href="/fotos"
        className="inline-flex rounded-full bg-wine px-8 py-3.5 font-serif text-2xl text-paper shadow-[0_12px_28px_-16px_rgba(122,46,42,0.9)] transition duration-200 hover:bg-wine-deep"
      >
        Fotos teilen
      </Link>
    </div>
  );
}
