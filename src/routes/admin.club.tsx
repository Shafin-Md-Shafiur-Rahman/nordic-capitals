import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { ImageUp, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import {
  Field,
  FormError,
  LoadError,
  Loading,
  PageHeader,
  SectionTitle,
  SelectField,
  ModuleOnly,
} from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import type { Tables, TablesUpdate } from "@/integrations/supabase/types";
import { FacebookFeedForm } from "@/components/admin/FacebookFeedForm";
import { describeError, unwrap } from "@/lib/admin";
import { assetUrl, CLUB_ASSETS_BUCKET } from "@/lib/club-profile";

export const Route = createFileRoute("/admin/club")({
  component: () => (
    <ModuleOnly module="club">
      <ClubPage />
    </ModuleOnly>
  ),
});

type ImageKind = "logo" | "favicon" | "banner";
const column = { logo: "logo_path", favicon: "favicon_path", banner: "banner_path" } as const;

const MAX_BYTES = 5 * 1024 * 1024;
const extensions: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/x-icon": "ico",
  "image/vnd.microsoft.icon": "ico",
};

const images: { kind: ImageKind; title: string; help: string; accept: string; preview: string }[] =
  [
    {
      kind: "logo",
      title: "Club logo",
      help: "Shown in the site header, footer and dashboard. A square PNG with a transparent background works best.",
      accept: "image/png,image/jpeg,image/webp",
      preview: "size-28 object-contain",
    },
    {
      kind: "banner",
      title: "Banner photo",
      help: "A wide team photo shown on the home page. Landscape, at least 1600 pixels wide.",
      accept: "image/png,image/jpeg,image/webp",
      preview: "aspect-[21/9] w-full max-w-xl object-cover",
    },
  ];

function useProfileRow() {
  return useQuery({
    queryKey: ["club-profile-row"],
    queryFn: async () =>
      unwrap(await supabase.from("club_profile").select("*").eq("id", 1).single()),
  });
}

function ClubPage() {
  const { data, isPending, error } = useProfileRow();

  return (
    <div className="max-w-3xl">
      <PageHeader
        title="Club"
        description="The club's name, active season, contact details, images and Facebook posts. They're used everywhere on the public website: the footer, the contact, club and home pages."
      />
      {isPending ? (
        <Loading />
      ) : error ? (
        <LoadError error={error} />
      ) : (
        <>
          <NameForm name={data.club_name} />
          <SeasonForm season={data.active_season} />
          <DetailsForm profile={data} />
          {images.map((image) => (
            <ImageUpload key={image.kind} {...image} path={data[column[image.kind]]} />
          ))}
          <FacebookFeedForm />
        </>
      )}
    </div>
  );
}

function useRefreshProfile() {
  const queryClient = useQueryClient();
  const router = useRouter();
  return async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["club-profile-row"] }),
      queryClient.invalidateQueries({ queryKey: ["club-profile"] }),
    ]);
    // Re-run the root loader so the sidebar and site header pick up the change.
    await router.invalidate();
  };
}

function NameForm({ name }: { name: string }) {
  const refresh = useRefreshProfile();
  const [value, setValue] = useState(name);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const clubName = value.trim();
    if (!clubName) return setError("Enter the club name.");
    setError(null);
    setPending(true);
    const { error } = await supabase
      .from("club_profile")
      .update({ club_name: clubName })
      .eq("id", 1);
    setPending(false);
    if (error) return setError(describeError(error));
    await refresh();
    toast.success("Club name saved");
  }

  return (
    <section>
      <SectionTitle>Club name</SectionTitle>
      <form className="flex max-w-lg flex-wrap items-end gap-3" onSubmit={handleSubmit}>
        <Field
          label="Name"
          name="club_name"
          required
          maxLength={80}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className="min-w-0 flex-1"
        />
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </Button>
      </form>
      <div className="mt-3 max-w-lg">
        <FormError message={error} />
      </div>
    </section>
  );
}

/** The season (year) the Achievements pages open on. */
function SeasonForm({ season }: { season: number }) {
  const refresh = useRefreshProfile();
  const [value, setValue] = useState(String(season));
  const [pending, setPending] = useState(false);
  const now = new Date().getFullYear();
  const years = Array.from(
    new Set([...Array.from({ length: 8 }, (_, i) => now + 1 - i), season]),
  ).sort((a, b) => b - a);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    const { error } = await supabase
      .from("club_profile")
      .update({ active_season: Number(value) })
      .eq("id", 1);
    setPending(false);
    if (error) return toast.error(describeError(error));
    await refresh();
    toast.success(`Active season is now ${value}`);
  }

  return (
    <section>
      <SectionTitle>Season settings</SectionTitle>
      <p className="-mt-2 mb-4 max-w-2xl text-sm text-muted-foreground">
        The active season is the year the Achievements pages (public and admin) show first. Visitors
        can still choose another year.
      </p>
      <form className="flex max-w-lg flex-wrap items-end gap-3" onSubmit={handleSubmit}>
        <SelectField
          label="Active season"
          name="active_season"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className="w-48"
        >
          {years.map((y) => (
            <option key={y} value={String(y)}>
              {y}
            </option>
          ))}
        </SelectField>
        <Button type="submit" disabled={pending || value === String(season)}>
          {pending ? "Saving…" : "Save"}
        </Button>
      </form>
    </section>
  );
}

function DetailsForm({ profile }: { profile: Tables<"club_profile"> }) {
  const refresh = useRefreshProfile();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const value = (name: string) => {
      const v = String(form.get(name) ?? "").trim();
      return v === "" ? null : v;
    };
    const values = {
      email: value("email"),
      phone: value("phone"),
      facebook_url: value("facebook_url"),
      instagram_url: value("instagram_url"),
      website_url: value("website_url"),
      business_id: value("business_id"),
      founded_on: value("founded_on"),
    };
    if (
      values.facebook_url &&
      !/^https:\/\/([a-z0-9-]+\.)*(facebook\.com|fb\.com)\//i.test(values.facebook_url)
    )
      return setError("The Facebook link should start with https://www.facebook.com/");
    if (
      values.instagram_url &&
      !/^https:\/\/([a-z0-9-]+\.)*instagram\.com\//i.test(values.instagram_url)
    )
      return setError("The Instagram link should start with https://www.instagram.com/");
    if (values.website_url && !/^https?:\/\//i.test(values.website_url))
      return setError("The website should start with https://");
    if (values.business_id && !/^\d{7}-\d$/.test(values.business_id))
      return setError("The Business ID looks like 1234567-8.");
    if (values.phone && !/^\+?[0-9 ]{5,20}$/.test(values.phone))
      return setError("Write the phone number with digits and spaces, e.g. +358 40 123 4567.");
    setError(null);
    setPending(true);
    const { error: saveError } = await supabase.from("club_profile").update(values).eq("id", 1);
    setPending(false);
    if (saveError)
      return setError(
        saveError.code === "23514"
          ? "Check the email address and links."
          : describeError(saveError),
      );
    await refresh();
    toast.success("Club details saved");
  }

  return (
    <section>
      <SectionTitle>Contact and club details</SectionTitle>
      <form className="grid max-w-3xl gap-4 sm:grid-cols-2" onSubmit={handleSubmit} noValidate>
        <Field label="Email" name="email" type="email" defaultValue={profile.email ?? ""} />
        <Field
          label="Phone"
          name="phone"
          type="tel"
          placeholder="+358 40 123 4567"
          defaultValue={profile.phone ?? ""}
        />
        <Field
          label="Facebook link"
          name="facebook_url"
          type="url"
          placeholder="https://www.facebook.com/…"
          defaultValue={profile.facebook_url ?? ""}
        />
        <Field
          label="Instagram link"
          name="instagram_url"
          type="url"
          placeholder="https://www.instagram.com/…"
          defaultValue={profile.instagram_url ?? ""}
        />
        <Field
          label="Website"
          name="website_url"
          type="url"
          placeholder="https://nordiccapitals.fi"
          defaultValue={profile.website_url ?? ""}
        />
        <Field
          label="Business ID (Y-tunnus)"
          name="business_id"
          placeholder="1234567-8"
          defaultValue={profile.business_id ?? ""}
        />
        <Field
          label="Foundation date"
          name="founded_on"
          type="date"
          defaultValue={profile.founded_on ?? ""}
        />
        <div className="flex items-end">
          <Button type="submit" disabled={pending}>
            {pending ? "Saving…" : "Save details"}
          </Button>
        </div>
        <div className="sm:col-span-2">
          <FormError message={error} />
          <p className="text-sm text-muted-foreground">Empty fields are hidden on the website.</p>
        </div>
      </form>
    </section>
  );
}

function ImageUpload({
  kind,
  title,
  help,
  accept,
  preview,
  path,
}: (typeof images)[number] & { path: string | null }) {
  const refresh = useRefreshProfile();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const url = assetUrl(path);
  const inputId = `upload-${kind}`;

  async function save(newPath: string | null) {
    const changes: TablesUpdate<"club_profile"> = { [column[kind]]: newPath };
    const { error } = await supabase.from("club_profile").update(changes).eq("id", 1);
    if (error) throw new Error(describeError(error));
    // Remove the previous file; a leftover file is harmless if this fails.
    if (path) await supabase.storage.from(CLUB_ASSETS_BUCKET).remove([path]);
    await refresh();
  }

  async function upload(file: File) {
    setError(null);
    const ext = extensions[file.type];
    if (!ext || !accept.split(",").includes(file.type))
      return setError("That file type isn't allowed here.");
    if (file.size > MAX_BYTES) return setError("The file is bigger than 5 MB.");

    setPending(true);
    try {
      // A new name each time, so browsers and the CDN don't show the old image.
      const newPath = `${kind}-${Date.now()}.${ext}`;
      const { error: uploadError } = await supabase.storage
        .from(CLUB_ASSETS_BUCKET)
        .upload(newPath, file, { contentType: file.type, cacheControl: "31536000" });
      if (uploadError) throw new Error(uploadError.message);
      await save(newPath);
      toast.success(`${title} updated`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed.");
    } finally {
      setPending(false);
    }
  }

  async function remove() {
    if (!window.confirm(`Remove the ${title.toLowerCase()}?`)) return;
    setPending(true);
    try {
      await save(null);
      toast.success(`${title} removed`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't remove it.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section aria-labelledby={`${inputId}-title`}>
      <SectionTitle>
        <span id={`${inputId}-title`}>{title}</span>
      </SectionTitle>
      <div className="rounded-xl border border-border bg-card shadow-card p-4">
        <div className="flex min-h-16 items-center justify-center rounded-md border border-dashed border-border bg-muted p-3">
          {url ? (
            <img src={url} alt={`Current ${title.toLowerCase()}`} className={preview} />
          ) : (
            <p className="text-sm text-muted-foreground">
              No {title.toLowerCase()} yet. The site uses its default.
            </p>
          )}
        </div>
        <p className="mt-3 text-sm text-muted-foreground">{help} Max 5 MB.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button asChild disabled={pending}>
            <label htmlFor={inputId} className="cursor-pointer">
              <ImageUp aria-hidden />
              {pending ? "Uploading…" : url ? "Replace" : "Upload"}
            </label>
          </Button>
          <input
            id={inputId}
            type="file"
            accept={accept}
            className="sr-only"
            disabled={pending}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) void upload(file);
            }}
          />
          {url && (
            <Button
              variant="ghost"
              className="text-destructive"
              disabled={pending}
              onClick={remove}
            >
              <Trash2 aria-hidden /> Remove
            </Button>
          )}
        </div>
        <div className="mt-3">
          <FormError message={error} />
        </div>
      </div>
    </section>
  );
}
