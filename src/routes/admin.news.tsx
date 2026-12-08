import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ExternalLink, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import {
  Badge,
  Empty,
  Field,
  FormDialog,
  LoadError,
  Loading,
  ModuleOnly,
  PageHeader,
  TextAreaField,
} from "@/components/admin/ui";
import { FileField } from "@/components/FileInput";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { describeError, emptyToNull, today, unwrap } from "@/lib/admin";
import {
  newsDate,
  removeSiteMedia,
  siteMediaUrl,
  uploadSiteMedia,
  type NewsPost,
} from "@/lib/site-content";

export const Route = createFileRoute("/admin/news")({
  component: () => (
    <ModuleOnly module="news">
      <NewsAdminPage />
    </ModuleOnly>
  ),
});

// Drafts and published posts, newest first.
function useAllNews() {
  return useQuery({
    queryKey: ["site", "news", "admin"],
    queryFn: async () =>
      unwrap(
        await supabase
          .from("news_posts")
          .select("*")
          .order("published_on", { ascending: false })
          .order("created_at", { ascending: false }),
      ),
  });
}

function NewsAdminPage() {
  const { data, isPending, error } = useAllNews();
  const published = (data ?? []).filter((p) => p.is_published);

  return (
    <div className="max-w-4xl">
      <PageHeader
        title="Club news"
        description="Write news for the website. Published posts appear on the News page, newest first, and the latest three are on the home page. Save as a draft to finish later."
        actions={<PostDialog />}
      />
      <div className="mt-8">
        {isPending ? (
          <Loading />
        ) : error ? (
          <LoadError error={error} />
        ) : data.length === 0 ? (
          <Empty>No news yet. Use “Write news” to publish the first post.</Empty>
        ) : (
          <ul className="divide-y divide-border rounded-md border border-border bg-card">
            {data.map((post) => {
              const onHome = published.slice(0, 3).some((p) => p.id === post.id);
              const image = siteMediaUrl(post.image_path);
              return (
                <li key={post.id} className="flex gap-4 p-4">
                  {image && (
                    <img
                      src={image}
                      alt=""
                      className="hidden size-20 shrink-0 rounded object-cover sm:block"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                      {newsDate(post)}
                      {post.is_published ? (
                        <Badge tone="good">Published</Badge>
                      ) : (
                        <Badge tone="neutral">Draft</Badge>
                      )}
                      {onHome && <Badge tone="warn">On the home page</Badge>}
                    </p>
                    <p className="mt-1 font-semibold text-navy">{post.title}</p>
                    <p className="line-clamp-2 text-sm text-muted-foreground">{post.summary}</p>
                    {post.is_published && (
                      <Link
                        to="/news/$slug"
                        params={{ slug: post.slug }}
                        target="_blank"
                        className="mt-1 inline-flex items-center gap-1 text-sm font-semibold text-primary underline-offset-4 hover:underline"
                      >
                        <ExternalLink className="size-3.5" aria-hidden /> View page /news/
                        {post.slug}
                      </Link>
                    )}
                  </div>
                  <div className="flex shrink-0 flex-col gap-1">
                    <PublishToggle post={post} />
                    <PostDialog post={post} />
                    <DeleteButton post={post} />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

function PublishToggle({ post }: { post: NewsPost }) {
  const queryClient = useQueryClient();
  return (
    <Button
      size="sm"
      variant={post.is_published ? "ghost" : "secondary"}
      onClick={async () => {
        const { error } = await supabase
          .from("news_posts")
          .update({ is_published: !post.is_published })
          .eq("id", post.id);
        if (error) return toast.error(describeError(error));
        await queryClient.invalidateQueries({ queryKey: ["site"] });
        toast.success(post.is_published ? "Moved back to drafts" : "Published");
      }}
    >
      {post.is_published ? "Unpublish" : "Publish"}
    </Button>
  );
}

function PostDialog({ post }: { post?: NewsPost }) {
  const queryClient = useQueryClient();
  return (
    <FormDialog
      wide
      title={post ? "Edit news" : "Write news"}
      submitLabel={post ? "Save" : "Save post"}
      trigger={
        post ? (
          <Button size="sm" variant="ghost" aria-label={`Edit ${post.title}`}>
            <Pencil aria-hidden /> Edit
          </Button>
        ) : (
          <Button>
            <Plus aria-hidden /> Write news
          </Button>
        )
      }
      onSubmit={async (form) => {
        const title = emptyToNull(form.get("title"));
        const summary = emptyToNull(form.get("summary"));
        const publishedOn = String(form.get("published_on") ?? "");
        if (!title || !summary) return "Add a headline and a short summary.";
        if (!/^\d{4}-\d{2}-\d{2}$/.test(publishedOn)) return "Pick the date.";

        let imagePath = post?.image_path ?? null;
        const file = form.get("image");
        if (file instanceof File && file.size > 0) {
          try {
            imagePath = await uploadSiteMedia("news", file);
          } catch (e) {
            return e instanceof Error ? e.message : "The picture couldn't be uploaded.";
          }
        }
        if (form.get("remove_image") === "on") imagePath = null;

        // Empty: made from the headline. The database keeps it unique.
        const slug = String(form.get("slug") ?? "").trim();
        const values = {
          title,
          slug: post && !slug ? post.slug : slug,
          summary,
          body: emptyToNull(form.get("body")),
          published_on: publishedOn,
          date_label: emptyToNull(form.get("date_label")),
          image_path: imagePath,
          is_published: form.get("is_published") === "on",
        };
        const { error } = post
          ? await supabase.from("news_posts").update(values).eq("id", post.id)
          : await supabase.from("news_posts").insert(values);
        if (error) {
          if (imagePath !== post?.image_path) await removeSiteMedia(imagePath);
          return describeError(error);
        }
        if (post?.image_path && imagePath !== post.image_path)
          await removeSiteMedia(post.image_path);
        await queryClient.invalidateQueries({ queryKey: ["site"] });
        toast.success(values.is_published ? "Published" : "Saved as draft");
        return null;
      }}
    >
      <Field label="Headline" name="title" required maxLength={150} defaultValue={post?.title} />
      <TextAreaField
        label="Summary"
        name="summary"
        required
        rows={3}
        maxLength={500}
        defaultValue={post?.summary}
      />
      <TextAreaField
        label="Full story (optional)"
        name="body"
        rows={10}
        maxLength={20000}
        defaultValue={post?.body ?? ""}
      />
      <p className="-mt-2 text-xs text-muted-foreground">
        Shown on the post's own page. Leave a blank line between paragraphs. Start a line with{" "}
        <code>## </code> for a heading or <code>- </code> for a bullet list, wrap words in{" "}
        <code>**</code> for bold. Web addresses become links.
      </p>
      <Field
        label="Page address (optional)"
        name="slug"
        maxLength={80}
        placeholder="made from the headline"
        defaultValue={post?.slug ?? ""}
        help={`The post's page is nordiccapitals.fi/news/${post?.slug ?? "your-headline"}. Changing it breaks links already shared.`}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Date"
          name="published_on"
          type="date"
          required
          defaultValue={post?.published_on ?? today()}
          help="Newer dates come first."
        />
        <Field
          label="Show instead of the date (optional)"
          name="date_label"
          maxLength={40}
          placeholder="e.g. November 2026"
          defaultValue={post?.date_label ?? ""}
        />
      </div>
      <div className="space-y-2">
        <FileField
          label="Banner photo (optional)"
          name="image"
          accept="image/png,image/jpeg,image/webp"
          help="Shown across the top of the post's page and on its card. Wide landscape photos work best. Max 5 MB."
        />
        {post?.image_path && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="remove_image" className="size-4" /> Remove current picture
          </label>
        )}
      </div>
      <label className="flex items-center gap-2 text-sm font-semibold">
        <input
          type="checkbox"
          name="is_published"
          defaultChecked={post ? post.is_published : true}
          className="size-4"
        />
        Publish on the website
      </label>
    </FormDialog>
  );
}

function DeleteButton({ post }: { post: NewsPost }) {
  const queryClient = useQueryClient();
  return (
    <Button
      size="sm"
      variant="ghost"
      className="text-destructive"
      aria-label={`Delete ${post.title}`}
      onClick={async () => {
        if (!window.confirm(`Delete “${post.title}”? This can't be undone.`)) return;
        const { error } = await supabase.from("news_posts").delete().eq("id", post.id);
        if (error) return toast.error(describeError(error));
        await removeSiteMedia(post.image_path);
        await queryClient.invalidateQueries({ queryKey: ["site"] });
        toast.success("Deleted");
      }}
    >
      <Trash2 aria-hidden /> Delete
    </Button>
  );
}
