import { Link } from "@tanstack/react-router";

import { club } from "@/lib/club-data";
import { useClubProfile } from "@/lib/club-profile";
import { ClubBadge } from "./ClubBadge";

const linkClass = "text-white/70 transition-colors hover:text-white";

export function Footer() {
  const profile = useClubProfile();
  const clubName = profile?.clubName ?? club.name;
  return (
    <footer className="bg-navy text-white">
      <div className="mx-auto grid max-w-6xl gap-12 px-4 pt-16 pb-12 md:grid-cols-[1.6fr_1fr_1fr]">
        <div>
          <div className="flex items-center gap-4">
            <ClubBadge className="size-16" src={profile?.logoUrl} alt="" />
            <p className="font-display text-3xl font-semibold">{clubName}</p>
          </div>
          <p className="mt-5 max-w-sm text-white/70">{club.intro}</p>
          <p className="mt-6 font-display text-2xl font-medium text-gold">
            {club.motto.join(". ")}.
          </p>
        </div>

        <nav aria-label="Footer">
          <h2 className="text-xl text-white">The club</h2>
          <ul className="mt-4 space-y-2.5">
            <li>
              <Link to="/teams" className={linkClass}>
                Squad
              </Link>
            </li>
            <li>
              <Link to="/fixtures" className={linkClass}>
                Matches
              </Link>
            </li>
            <li>
              <Link to="/news" className={linkClass}>
                News
              </Link>
            </li>
            <li>
              <Link to="/about" className={linkClass}>
                About and management
              </Link>
            </li>
            <li>
              <Link to="/register" className={linkClass}>
                Register as a player
              </Link>
            </li>
          </ul>
        </nav>

        <div>
          <h2 className="text-xl text-white">Get in touch</h2>
          <ul className="mt-4 space-y-2.5">
            <li>
              <a href={`mailto:${club.email}`} className={`${linkClass} break-all`}>
                {club.email}
              </a>
            </li>
            <li>
              <a href={club.facebook} target="_blank" rel="noreferrer" className={linkClass}>
                Facebook
              </a>
            </li>
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-6 text-sm text-white/50">
          <p>
            © {new Date().getFullYear()} {clubName} Cricket Club, Finland
          </p>
          <Link to="/signin" className="transition-colors hover:text-white">
            Member sign in
          </Link>
        </div>
      </div>
    </footer>
  );
}
