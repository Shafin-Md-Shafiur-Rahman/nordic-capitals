import { Link } from "@tanstack/react-router";

import { ClubBadge } from "@/components/site/ClubBadge";
import { useClubProfile } from "@/lib/club-profile";
import { newsDate, siteMediaUrl } from "@/lib/site-content";

/** A news post as a card linking to its page. */
export function NewsCard({
  post,
  large = false,
}: {
  post: { slug: string; title: string; summary: string; image_path: string | null } & Parameters<
    typeof newsDate
  >[0];
  large?: boolean;
}) {
  const image = siteMediaUrl(post.image_path);
  const logo = useClubProfile()?.logoUrl;
  return (
    <Link
      to="/news/$slug"
      params={{ slug: post.slug }}
      className={`group flex h-full flex-col overflow-hidden rounded-xl ${large ? "md:grid md:grid-cols-[1.25fr_1fr]" : ""} border border-border bg-card shadow-card transition-all hover:-translate-y-0.5 hover:shadow-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring`}
    >
      <div
        className={`overflow-hidden bg-navy ${large ? "aspect-[16/9] md:aspect-auto md:min-h-80" : "aspect-[16/9]"}`}
      >
        {image ? (
          <img
            src={image}
            alt=""
            loading="lazy"
            className="size-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
        ) : (
          <div className="flex size-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-navy to-primary">
            <ClubBadge src={logo} alt="" className="w-20 opacity-90 drop-shadow" />
            <span className="font-display text-lg text-gold">Club news</span>
          </div>
        )}
      </div>
      <div className={`flex flex-1 flex-col ${large ? "p-6 md:p-8" : "p-5"}`}>
        <p className="text-sm font-medium text-muted-foreground">{newsDate(post)}</p>
        <h3
          className={`mt-1 leading-tight text-navy group-hover:text-primary ${large ? "text-3xl sm:text-4xl" : "text-2xl"}`}
        >
          {post.title}
        </h3>
        <p
          className={`mt-2 text-muted-foreground ${large ? "line-clamp-3 text-lg" : "line-clamp-3"}`}
        >
          {post.summary}
        </p>
        <span className="mt-auto pt-4 text-sm font-semibold text-primary">Read more →</span>
      </div>
    </Link>
  );
}
