import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, CalendarDays, Share2 } from "lucide-react";
import { toast } from "sonner";

import { NewsCard } from "@/components/site/NewsCard";
import { StoryText } from "@/components/site/StoryText";
import { textLink } from "@/components/site/styles";
import { newsDate, newsPostQuery, newsQuery, siteMediaUrl } from "@/lib/site-content";
import { copyText } from "@/lib/utils";

// One news post as a blog page with its banner photo.
// Rendered in the browser: posts are added after the static site is built.
export const Route = createFileRoute("/news_/$slug")({
  ssr: false,
  loader: ({ context, params }) => context.queryClient.ensureQueryData(newsPostQuery(params.slug)),
  head: ({ loaderData }) => {
    const title = loaderData ? `${loaderData.title} — Nordic Capitals` : "News — Nordic Capitals";
    const image = siteMediaUrl(loaderData?.image_path);
    return {
      meta: [
        { title },
        ...(loaderData
          ? [
              { name: "description", content: loaderData.summary },
              { property: "og:title", content: loaderData.title },
              { property: "og:description", content: loaderData.summary },
              { property: "og:type", content: "article" },
              ...(image ? [{ property: "og:image", content: image }] : []),
            ]
          : []),
      ],
    };
  },
  component: NewsPostPage,
  pendingComponent: () => (
    <p className="mx-auto max-w-3xl px-4 py-24 text-muted-foreground" role="status">
      Loading…
    </p>
  ),
});

function NewsPostPage() {
  const { slug } = Route.useParams();
  const { data: post } = useQuery(newsPostQuery(slug));
  const { data: all } = useQuery(newsQuery);

  if (!post)
    return (
      <div className="mx-auto max-w-3xl px-4 py-24">
        <h1 className="text-5xl text-navy">Post not found</h1>
        <p className="mt-4 text-lg text-muted-foreground">
          It may have been moved or unpublished.{" "}
          <Link to="/news" className={textLink}>
            See all club news
          </Link>
        </p>
      </div>
    );

  const banner = siteMediaUrl(post.image_path);
  const more = (all ?? []).filter((p) => p.id !== post.id).slice(0, 3);

  async function share() {
    const url = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({ title: post!.title, text: post!.summary, url });
        return;
      } catch {
        // Cancelled: fall back to copying.
      }
    }
    if (await copyText(url)) toast.success("Link copied");
  }

  return (
    <article>
      <header className="relative isolate overflow-hidden bg-navy text-white">
        {banner && (
          <>
            <img src={banner} alt="" className="absolute inset-0 -z-20 size-full object-cover" />
            <div
              aria-hidden
              className="absolute inset-0 -z-10 bg-gradient-to-t from-navy via-navy/75 to-navy/30"
            />
          </>
        )}
        <div
          className={`mx-auto max-w-4xl px-4 ${banner ? "pt-40 pb-14 sm:pt-56" : "pt-14 pb-12 sm:pt-20"}`}
        >
          <Link
            to="/news"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-white/80 hover:text-white"
          >
            <ArrowLeft className="size-4" aria-hidden /> Club news
          </Link>
          <h1 className="mt-4 text-[clamp(2.5rem,6vw,4.5rem)] leading-[1.02]">{post.title}</h1>
          <p className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-white/80">
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays className="size-4 text-gold" aria-hidden /> {newsDate(post)}
            </span>
            <button
              type="button"
              onClick={share}
              className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-sm font-semibold ring-1 ring-white/25 hover:bg-white/20"
            >
              <Share2 className="size-3.5" aria-hidden /> Share
            </button>
          </p>
        </div>
      </header>

      <div className="mx-auto max-w-3xl px-4 pt-12 pb-20">
        <p className="border-l-4 border-gold pl-5 font-display text-2xl leading-snug text-navy">
          {post.summary}
        </p>
        {post.body && (
          <div className="mt-10">
            <StoryText text={post.body} />
          </div>
        )}
      </div>

      {more.length > 0 && (
        <aside className="border-t border-border bg-secondary/40">
          <div className="mx-auto max-w-6xl px-4 py-16">
            <h2 className="text-3xl text-navy">More club news</h2>
            <div className="mt-6 grid gap-5 md:grid-cols-3">
              {more.map((p) => (
                <NewsCard key={p.id} post={p} />
              ))}
            </div>
          </div>
        </aside>
      )}
    </article>
  );
}
