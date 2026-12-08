import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import {
  Empty,
  Field,
  FormDialog,
  LoadError,
  Loading,
  ModuleOnly,
  PageHeader,
} from "@/components/admin/ui";
import { FileField } from "@/components/FileInput";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { describeError, emptyToNull } from "@/lib/admin";
import {
  homePicturesQuery,
  removeSiteMedia,
  siteMediaUrl,
  uploadSiteMedia,
  type HomePicture,
} from "@/lib/site-content";

export const Route = createFileRoute("/admin/home-pictures")({
  component: () => (
    <ModuleOnly module="home_pictures">
      <HomePicturesPage />
    </ModuleOnly>
  ),
});

function HomePicturesPage() {
  const { data, isPending, error } = useQuery(homePicturesQuery);
  const queryClient = useQueryClient();

  async function move(index: number, by: -1 | 1) {
    if (!data) return;
    const order = [...data];
    const [item] = order.splice(index, 1);
    order.splice(index + by, 0, item);
    const results = await Promise.all(
      order.map((p, i) => supabase.from("home_pictures").update({ sort_order: i }).eq("id", p.id)),
    );
    const failed = results.find((r) => r.error);
    if (failed?.error) toast.error(describeError(failed.error));
    await queryClient.invalidateQueries({ queryKey: ["site"] });
  }

  return (
    <div className="max-w-4xl">
      <PageHeader
        title="Home pictures"
        description="Photos behind the header on the home page. They fade in over the navy background and take turns every few seconds, in this order. With none, the header stays plain navy."
        actions={<AddPictureDialog nextOrder={data?.length ?? 0} />}
      />
      <div className="mt-8">
        {isPending ? (
          <Loading />
        ) : error ? (
          <LoadError error={error} />
        ) : data.length === 0 ? (
          <Empty>No pictures yet. Wide team or match photos work best.</Empty>
        ) : (
          <ol className="grid gap-4 sm:grid-cols-2">
            {data.map((picture, index) => (
              <li
                key={picture.id}
                className="overflow-hidden rounded-md border border-border bg-card"
              >
                <img
                  src={siteMediaUrl(picture.image_path) ?? undefined}
                  alt={picture.alt ?? ""}
                  className="aspect-[16/9] w-full object-cover"
                />
                <div className="flex items-center gap-2 p-3">
                  <p className="min-w-0 flex-1 truncate text-sm text-muted-foreground">
                    {index + 1}. {picture.alt || "No description"}
                  </p>
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label="Move earlier"
                    disabled={index === 0}
                    onClick={() => move(index, -1)}
                  >
                    <ArrowUp aria-hidden />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label="Move later"
                    disabled={index === data.length - 1}
                    onClick={() => move(index, 1)}
                  >
                    <ArrowDown aria-hidden />
                  </Button>
                  <DeleteButton picture={picture} />
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}

function AddPictureDialog({ nextOrder }: { nextOrder: number }) {
  const queryClient = useQueryClient();
  return (
    <FormDialog
      title="Add home picture"
      submitLabel="Add picture"
      trigger={
        <Button>
          <Plus aria-hidden /> Add picture
        </Button>
      }
      onSubmit={async (form) => {
        const file = form.get("image");
        if (!(file instanceof File) || file.size === 0) return "Choose a photo.";
        let path: string;
        try {
          path = await uploadSiteMedia("home", file);
        } catch (e) {
          return e instanceof Error ? e.message : "The photo couldn't be uploaded.";
        }
        const { error } = await supabase.from("home_pictures").insert({
          image_path: path,
          alt: emptyToNull(form.get("alt")),
          sort_order: nextOrder,
        });
        if (error) {
          await removeSiteMedia(path);
          return describeError(error);
        }
        await queryClient.invalidateQueries({ queryKey: ["site"] });
        toast.success("Picture added");
        return null;
      }}
    >
      <FileField
        label="Photo"
        name="image"
        required
        accept="image/png,image/jpeg,image/webp"
        help="Landscape, at least 1600 pixels wide. Max 5 MB."
      />
      <Field
        label="Description"
        name="alt"
        maxLength={200}
        placeholder="e.g. The squad after the Finn-Bangla final"
        help="Read out by screen readers."
      />
    </FormDialog>
  );
}

function DeleteButton({ picture }: { picture: HomePicture }) {
  const queryClient = useQueryClient();
  return (
    <Button
      size="icon"
      variant="ghost"
      className="text-destructive"
      aria-label="Remove picture"
      onClick={async () => {
        if (!window.confirm("Remove this picture from the home page?")) return;
        const { error } = await supabase.from("home_pictures").delete().eq("id", picture.id);
        if (error) return toast.error(describeError(error));
        await removeSiteMedia(picture.image_path);
        await queryClient.invalidateQueries({ queryKey: ["site"] });
        toast.success("Removed");
      }}
    >
      <Trash2 aria-hidden />
    </Button>
  );
}
