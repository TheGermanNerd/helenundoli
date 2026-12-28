import Link from "next/link";

export function AdminFrame({
  children,
  wide = false,
}: {
  children: React.ReactNode;
  wide?: boolean;
}) {
  const width = wide ? "max-w-[96rem]" : "max-w-6xl";
  return (
    <div className="min-h-full">
      <header className="sticky top-0 z-30 border-b border-gold/40 bg-linen/90 backdrop-blur-md print:hidden">
        <div className={`mx-auto flex ${width} items-center justify-between px-5 py-3`}>
          <Link href="/" className="font-script text-3xl leading-none text-bronze">
            Helen & Oliver
          </Link>
          <Link href="/" className="font-serif text-[0.68rem] font-medium tracking-[0.16em] text-ink-soft uppercase hover:text-bronze">
            Zur Einladung
          </Link>
        </div>
      </header>
      <main className={`mx-auto ${width} px-5 py-10`}>{children}</main>
    </div>
  );
}
