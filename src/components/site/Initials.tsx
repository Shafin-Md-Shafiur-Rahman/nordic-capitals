export function Initials({
  name,
  className = "size-12 text-lg",
}: {
  name: string;
  className?: string;
}) {
  const letters = name
    .replace(/^(Md|Sk)\.?\s+/i, "")
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("");

  return (
    <span
      aria-hidden
      className={`flex shrink-0 items-center justify-center rounded-full bg-sky font-display text-navy ${className}`}
    >
      {letters}
    </span>
  );
}
