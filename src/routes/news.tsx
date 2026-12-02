import { createFileRoute } from "@tanstack/react-router";

import { ListRow, PageHeader } from "@/components/site/ui";
import { textLink } from "@/components/site/styles";
import { club, news } from "@/lib/club-data";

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
  component: NewsPage,
});

function NewsPage() {
  return (
    <div>
      <PageHeader title="Club news">
        Highlights from the club's Facebook page.{" "}
        <a
          href={club.facebook}
          target="_blank"
          rel="noreferrer"
          className="font-semibold text-white underline decoration-white/40 underline-offset-4 hover:decoration-white"
        >
          See every post on Facebook
        </a>
      </PageHeader>
      <div className="mx-auto max-w-6xl px-4 pt-8 pb-24">
        <ol>
          {news.map((item) => (
            <ListRow
              key={item.title}
              when={item.date}
              title={item.title}
              detail={<p className="max-w-2xl">{item.summary}</p>}
            />
          ))}
        </ol>
        <p className="mt-10 text-lg text-muted-foreground">
          Looking for older posts?{" "}
          <a href={club.facebook} target="_blank" rel="noreferrer" className={textLink}>
            Visit the club on Facebook
          </a>
        </p>
      </div>
    </div>
  );
}
