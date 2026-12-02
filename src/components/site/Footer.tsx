import { Link } from "@tanstack/react-router";

import { club } from "@/lib/club-data";
import { useClubProfile } from "@/lib/club-profile";
import { ClubBadge } from "./ClubBadge";

export function Footer() {
  const profile = useClubProfile();
  const clubName = profile?.clubName ?? club.name;
  return (
    <footer className="bg-navy text-white">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <div className="flex items-center gap-3">
            <ClubBadge
              className="size-12 rounded-lg bg-white p-1"
              src={profile?.logoUrl}
              alt={`${clubName} badge`}
            />
            <p className="font-display text-2xl">{clubName}</p>
          </div>
          <p className="mt-4 max-w-sm text-white/75">{club.intro}</p>
          <p className="mt-4 font-display text-xl text-sky">{club.hashtag}</p>
        </div>

        <div>
          <h2 className="text-xl">Explore</h2>
          <ul className="mt-3 space-y-2 text-white/75">
            <li>
              <Link to="/teams" className="hover:text-white">
                Squad
              </Link>
            </li>
            <li>
              <Link to="/fixtures" className="hover:text-white">
                Matches
              </Link>
            </li>
            <li>
              <Link to="/news" className="hover:text-white">
                News
              </Link>
            </li>
            <li>
              <Link to="/about" className="hover:text-white">
                The club
              </Link>
            </li>
            <li>
              <Link to="/signin" className="hover:text-white">
                Admin sign in
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h2 className="text-xl">Get in touch</h2>
          <ul className="mt-3 space-y-2 text-white/75">
            <li>
              <a href={`mailto:${club.email}`} className="break-all hover:text-white">
                {club.email}
              </a>
            </li>
            <li>
              <a href={club.facebook} target="_blank" rel="noreferrer" className="hover:text-white">
                Facebook
              </a>
            </li>
          </ul>
        </div>
      </div>
      <div className="border-t border-white/15 py-5 text-center text-sm text-white/60">
        © {new Date().getFullYear()} {clubName} Cricket Club, Finland
      </div>
    </footer>
  );
}
