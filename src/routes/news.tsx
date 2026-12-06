import { createFileRoute } from "@tanstack/react-router";

import { NewsCard } from "@/components/site/NewsCard";
import { PageHeader } from "@/components/site/ui";
import { textLink } from "@/components/site/styles";
import { clubContact, useClubProfile } from "@/lib/club-profile";
import { club } from "@/lib/club-data";
import { newsQuery } from "@/lib/site-content";

const title = "News — Nordic Capitals Cricket Club";
const description =
  "Club news from Nordic Capitals: matches, new players, the 2027 managing board and community events.";

export const Route = createFileRoute("/news")({
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
    ],
  }),
  loader: ({ context }) => context.queryClient.fetchQuery(newsQuery),
  component: NewsPage,
});

function NewsPage() {
  const news = Route.useLoaderData();
  const facebook = clubContact(useClubProfile()).facebookUrl ?? undefined;
  return (
    <div>
      <PageHeader title="Club news">
        Stories from the club: matches, players and community.{" "}
        <a
          href={facebook}
          target="_blank"
          rel="noreferrer"
          className="font-semibold text-white underline decoration-white/40 underline-offset-4 hover:decoration-white"
        >
          See every post on Facebook
        </a>
      </PageHeader>
      <div className="mx-auto max-w-6xl px-4 pt-8 pb-24">
        {news.length === 0 ? (
          <p className="py-8 text-lg text-muted-foreground">No news yet.</p>
        ) : (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {news.map((post, i) => (
              <div key={post.id} className={i === 0 ? "md:col-span-2 lg:col-span-3" : undefined}>
                <NewsCard post={post} large={i === 0} />
              </div>
            ))}
          </div>
        )}
        <p className="mt-10 text-lg text-muted-foreground">
          Looking for older posts?{" "}
          <a href={facebook} target="_blank" rel="noreferrer" className={textLink}>
            Visit the club on Facebook
          </a>
        </p>
      </div>
    </div>
  );
}
