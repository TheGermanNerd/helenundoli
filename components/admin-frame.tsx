export function AdminFrame({
  children,
  wide = false,
}: {
  children: React.ReactNode;
  wide?: boolean;
}) {
  const width = wide ? "max-w-[96rem]" : "max-w-6xl";
  return <main className={`mx-auto ${width}`}>{children}</main>;
}
