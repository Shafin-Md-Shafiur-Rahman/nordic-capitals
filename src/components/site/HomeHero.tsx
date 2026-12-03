import { Link } from "@tanstack/react-router";
import { useEffect, useState, type CSSProperties } from "react";

import { ClubBadge } from "@/components/site/ClubBadge";
import { button } from "@/components/site/styles";
import { club } from "@/lib/club-data";
import { useSignedIn } from "@/lib/use-signed-in";
import { siteMediaUrl, type HomePicture } from "@/lib/site-content";

const SLIDE_MS = 7000;

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(query.matches);
    const onChange = () => setReduced(query.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);
  return reduced;
}

/**
 * Home page header. Photos added under Home pictures in the dashboard fade in
 * over the navy background and take turns; the badge rises into place once.
 */
export function HomeHero({
  pictures,
  logoUrl,
  clubName,
}: {
  pictures: HomePicture[];
  logoUrl: string | null | undefined;
  clubName: string;
}) {
  const reduced = usePrefersReducedMotion();
  const signedIn = useSignedIn();
  const [current, setCurrent] = useState(0);
  const [loaded, setLoaded] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (pictures.length < 2 || reduced) return;
    const timer = window.setInterval(() => setCurrent((i) => (i + 1) % pictures.length), SLIDE_MS);
    return () => window.clearInterval(timer);
  }, [pictures.length, reduced]);

  return (
    <section className="relative isolate overflow-hidden bg-navy text-white">
      {pictures.length > 0 && (
        <div aria-hidden className="absolute inset-0 -z-10">
          {pictures.map((picture, index) => {
            const url = siteMediaUrl(picture.image_path);
            if (!url) return null;
            const visible = index === current && loaded.has(picture.id);
            return (
              <img
                key={picture.id}
                src={url}
                alt=""
                // Only the first photo loads straight away; the rest load later.
                loading={index === 0 ? "eager" : "lazy"}
                onLoad={() => setLoaded((prev) => new Set(prev).add(picture.id))}
                className={`absolute inset-0 size-full object-cover transition-opacity duration-[1500ms] ease-out motion-reduce:transition-none ${visible ? "opacity-100" : "opacity-0"}`}
              />
            );
          })}
          {/* Navy wash keeps the text readable on any photo. */}
          <div className="absolute inset-0 bg-[linear-gradient(90deg,oklch(0.22_0.05_262/0.94)_0%,oklch(0.22_0.05_262/0.8)_45%,oklch(0.22_0.05_262/0.45)_100%)]" />
          <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-navy/70 to-transparent" />
        </div>
      )}

      <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 pt-14 pb-28 sm:pt-20 lg:grid-cols-[1.25fr_1fr] lg:pb-36">
        <div>
          <h1 className="text-[clamp(4rem,11vw,8.5rem)]">
            Nordic
            <br />
            Capitals
          </h1>
          <p className="mt-7 max-w-lg text-xl leading-relaxed text-white/80">{club.intro}</p>
          <div className="mt-9 flex flex-wrap gap-3">
            {!signedIn && (
              <Link to="/register" className={button.onDark}>
                Join the club
              </Link>
            )}
            <Link to="/fixtures" className={button.outlineOnDark}>
              See matches
            </Link>
          </div>
        </div>
        <div className="order-first flex justify-start lg:order-none lg:justify-end">
          <div className="animate-badge-enter drop-shadow-[0_20px_40px_rgb(0_0_0/0.4)]">
            <div
              className={logoUrl ? "badge-shine" : undefined}
              style={
                logoUrl ? ({ "--badge-mask": `url("${logoUrl}")` } as CSSProperties) : undefined
              }
            >
              <ClubBadge
                src={logoUrl}
                alt={`${clubName} badge`}
                className="size-36 sm:size-48 lg:size-[26rem]"
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
