// Stand-in mark until a logo is uploaded in the admin "Club" page
// (or a file is put in public/brand/ and LOGO_SRC is set).
const LOGO_SRC: string | null = null;

/** src: the logo uploaded in the admin "Club" page, when there is one. */
export function ClubBadge({
  className = "size-11",
  src,
  alt = "Nordic Capitals badge",
}: {
  className?: string;
  src?: string | null;
  alt?: string;
}) {
  const logo = src ?? LOGO_SRC;
  if (logo) {
    return <img src={logo} alt={alt} className={`${className} object-contain`} />;
  }

  return (
    <svg viewBox="0 0 48 56" role="img" aria-label="Nordic Capitals" className={className}>
      <path d="M24 2 45 9v19c0 13-9 21-21 26C12 49 3 41 3 28V9Z" fill="var(--navy)" />
      <path d="M24 6.5 41 12v16c0 10.5-7 17.3-17 21.6C14 45.3 7 38.5 7 28V12Z" fill="var(--sky)" />
      <path d="M7 30h34c-1 9-7.5 14.8-17 19.2C14.5 44.8 8 39 7 30Z" fill="var(--navy)" />
      <text
        x="24"
        y="25"
        textAnchor="middle"
        fontFamily="Barlow Condensed, Arial Narrow, sans-serif"
        fontStyle="italic"
        fontWeight="800"
        fontSize="15"
        fill="var(--navy)"
      >
        NC
      </text>
      <circle cx="24" cy="39" r="4.5" fill="var(--ball)" />
      <path
        d="M21 36.5c2 1.5 4 1.5 6 0M21 41.5c2-1.5 4-1.5 6 0"
        stroke="white"
        strokeWidth="0.8"
        fill="none"
      />
    </svg>
  );
}
