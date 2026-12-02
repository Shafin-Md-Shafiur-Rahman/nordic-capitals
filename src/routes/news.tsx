import { createFileRoute } from "@tanstack/react-router";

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
    <div className="mx-auto max-w-3xl px-4 py-16">
      <h1 className="text-4xl text-navy sm:text-5xl">Club news</h1>
      <p className="mt-4 text-lg text-muted-foreground">
        Highlights from the club's Facebook page.{" "}
        <a
          href={club.facebook}
          target="_blank"
          rel="noreferrer"
          className="font-semibold text-primary underline"
        >
          See every post on Facebook
        </a>
        .
      </p>
      <ol className="mt-12 border-l-4 border-sky">
        {news.map((item) => (
          <li key={item.title} className="relative pb-10 pl-7 last:pb-0">
            <span
              aria-hidden
              className="absolute top-1.5 -left-[10px] size-4 rounded-full border-4 border-background bg-navy"
            />
            <p className="text-sm font-semibold text-primary">{item.date}</p>
            <h2 className="mt-1 text-2xl text-navy">{item.title}</h2>
            <p className="mt-2 text-muted-foreground">{item.summary}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}
