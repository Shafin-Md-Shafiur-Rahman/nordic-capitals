import { useQuery } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";

import { SectionHeading } from "@/components/site/ui";
import { textLink } from "@/components/site/styles";
import { facebookPostsQuery } from "@/lib/facebook";

const dateFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
});

/** The club's 3 latest Facebook posts in one row. Hidden until there are posts. */
export function FacebookPosts({ pageUrl }: { pageUrl: string | null }) {
  const { data: posts = [] } = useQuery(facebookPostsQuery);
  if (posts.length === 0) return null;
  return (
    <section className="mx-auto max-w-6xl px-4 pt-24">
      <SectionHeading
        title="On Facebook"
        action={
          pageUrl ? (
            <a href={pageUrl} target="_blank" rel="noreferrer" className={textLink}>
              Follow us
            </a>
          ) : undefined
        }
      />
      <ul className="mt-8 grid gap-6 md:grid-cols-3">
        {posts.map((post) => (
          <li key={post.id}>
            <a
              href={post.link}
              target="_blank"
              rel="noreferrer"
              className="group flex h-full flex-col overflow-hidden rounded-xl border border-border bg-card shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
            >
              {post.picture ? (
                <img
                  src={post.picture}
                  alt=""
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  className="aspect-[4/3] w-full bg-secondary object-cover"
                />
              ) : (
                <div className="flex aspect-[4/3] w-full items-center bg-navy p-6">
                  <p className="line-clamp-6 font-display text-xl leading-snug whitespace-pre-line text-white">
                    {post.message}
                  </p>
                </div>
              )}
              <div className="flex flex-1 flex-col p-5">
                <time
                  dateTime={post.created}
                  className="text-xs font-semibold tracking-wider text-muted-foreground uppercase"
                >
                  {dateFormat.format(new Date(post.created))}
                </time>
                {post.message && post.picture && (
                  <p className="mt-2 line-clamp-4 text-[0.9375rem] whitespace-pre-line text-foreground">
                    {post.message}
                  </p>
                )}
                <span className="mt-auto inline-flex items-center gap-1 pt-4 text-sm font-semibold text-primary group-hover:underline">
                  Read on Facebook <ExternalLink className="size-3.5" aria-hidden />
                </span>
              </div>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
