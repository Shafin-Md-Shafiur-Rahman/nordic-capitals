import { Link } from "@tanstack/react-router";
import { Menu, X } from "lucide-react";
import { useState } from "react";

import { club } from "@/lib/club-data";
import { useClubProfile } from "@/lib/club-profile";
import { ClubBadge } from "./ClubBadge";

const nav = [
  { to: "/", label: "Home" },
  { to: "/teams", label: "Squad" },
  { to: "/fixtures", label: "Matches" },
  { to: "/news", label: "News" },
  { to: "/about", label: "Club" },
  { to: "/contact", label: "Contact" },
] as const;

const linkClass =
  "rounded-full px-3.5 py-2 text-sm font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-navy focus-visible:outline-2 focus-visible:outline-ring";

export function Header() {
  const profile = useClubProfile();
  const clubName = profile?.clubName ?? club.name;
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-50 border-b border-border/70 bg-background/80 backdrop-blur-xl backdrop-saturate-150">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
        <Link to="/" className="flex items-center gap-3" onClick={() => setOpen(false)}>
          <ClubBadge src={profile?.logoUrl} alt={`${clubName} badge`} />
          <span className="font-display text-lg text-navy">{clubName}</span>
        </Link>

        <nav aria-label="Main" className="hidden items-center gap-1 lg:flex">
          {nav.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              activeOptions={{ exact: item.to === "/" }}
              activeProps={{
                className: "bg-secondary text-primary",
              }}
              className={linkClass}
            >
              {item.label}
            </Link>
          ))}
          <a
            href={club.facebook}
            target="_blank"
            rel="noreferrer"
            className="ml-3 rounded-full bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground shadow-sm shadow-primary/25 transition-all hover:bg-primary/90 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            Follow on Facebook
          </a>
        </nav>

        <button
          type="button"
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
          aria-controls="mobile-nav"
          className="rounded-lg border border-border bg-card p-2 shadow-sm lg:hidden"
          onClick={() => setOpen((v) => !v)}
        >
          {open ? <X className="size-5" /> : <Menu className="size-5" />}
        </button>
      </div>

      {open && (
        <nav
          id="mobile-nav"
          aria-label="Main"
          className="border-t border-border px-4 pb-4 lg:hidden"
        >
          {nav.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              activeOptions={{ exact: item.to === "/" }}
              activeProps={{ className: "text-primary" }}
              onClick={() => setOpen(false)}
              className="block py-3 text-base font-semibold text-muted-foreground"
            >
              {item.label}
            </Link>
          ))}
          <a
            href={club.facebook}
            target="_blank"
            rel="noreferrer"
            className="mt-2 block rounded-md bg-primary px-4 py-3 text-center font-semibold text-primary-foreground"
          >
            Follow on Facebook
          </a>
        </nav>
      )}
    </header>
  );
}
