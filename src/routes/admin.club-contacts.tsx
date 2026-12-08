import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import {
  Building2,
  Copy,
  Facebook,
  Globe,
  Mail,
  MessageCircle,
  Pencil,
  Phone,
  Plus,
  Search,
  Trash2,
  UserRound,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import {
  Empty,
  Field,
  FormDialog,
  LoadError,
  Loading,
  ModuleOnly,
  PageHeader,
  SelectField,
  TextAreaField,
} from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { describeError, emptyToNull, unwrap } from "@/lib/admin";
import { whatsappUrl } from "@/lib/site-content";
import { copyText } from "@/lib/utils";

type Club = Tables<"clubs">;
type ClubContact = Tables<"club_contacts"> & {
  clubs: Pick<Club, "name" | "facebook_url" | "website_url"> | null;
};

export const Route = createFileRoute("/admin/club-contacts")({
  component: () => (
    <ModuleOnly module="club_contacts">
      <ClubContactsPage />
    </ModuleOnly>
  ),
});

function useContacts() {
  return useQuery({
    queryKey: ["club-contacts"],
    queryFn: async () =>
      unwrap(
        await supabase
          .from("club_contacts")
          .select("*, clubs(name, facebook_url, website_url)")
          .order("club_name", { nullsFirst: false })
          .order("person_name"),
      ),
  });
}

function useClubs() {
  return useQuery({
    queryKey: ["club-contacts", "clubs"],
    queryFn: async () => unwrap(await supabase.from("clubs").select("*").order("name")),
  });
}

/** "nordic.capitals", "facebook.com/x" or a full address -> a link. */
function webUrl(value: string, facebook = false) {
  const v = value.trim();
  if (/^https?:\/\//i.test(v)) return v;
  if (/^(www\.|[a-z0-9-]+\.[a-z]{2,})/i.test(v) && v.includes(".") && !facebook)
    return `https://${v}`;
  if (/^(www\.)?(facebook|fb)\.com\//i.test(v)) return `https://${v}`;
  return facebook ? `https://facebook.com/${v.replace(/^@/, "")}` : `https://${v}`;
}

function displayUrl(value: string) {
  return value.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "");
}

function whatsappOf(c: ClubContact) {
  return c.whatsapp_same_as_phone ? c.phone : c.whatsapp;
}

function ClubContactsPage() {
  const [tab, setTab] = useState<"contacts" | "clubs">("contacts");
  const clubs = useClubs();
  const tabClass = (on: boolean) =>
    `rounded-md px-4 py-2 text-sm font-semibold transition-colors ${on ? "bg-card text-navy shadow-sm ring-1 ring-border" : "text-muted-foreground hover:text-navy"}`;

  return (
    <div className="max-w-6xl">
      <PageHeader
        title="Club communication"
        description="Other clubs, and contact details of people at clubs, leagues and venues. Only admins can see this page."
        actions={tab === "contacts" ? <ContactDialog /> : <ClubDialog />}
      />
      <div
        role="tablist"
        aria-label="Club communication"
        className="mt-6 inline-flex gap-1 rounded-lg bg-muted p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === "contacts"}
          className={tabClass(tab === "contacts")}
          onClick={() => setTab("contacts")}
        >
          Contacts
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "clubs"}
          className={tabClass(tab === "clubs")}
          onClick={() => setTab("clubs")}
        >
          Club list{clubs.data ? ` (${clubs.data.length})` : ""}
        </button>
      </div>
      {tab === "contacts" ? <ContactsTab /> : <ClubsTab />}
    </div>
  );
}

function ContactsTab() {
  const { data, isPending, error } = useContacts();
  const [query, setQuery] = useState("");

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!data || !q) return data ?? [];
    return data.filter((c) =>
      [c.club_name, c.person_name].some((v) => v?.toLowerCase().includes(q)),
    );
  }, [data, query]);

  const clubs = new Set((data ?? []).map((c) => c.club_name?.trim().toLowerCase()).filter(Boolean));

  return (
    <div>
      {isPending ? (
        <Loading />
      ) : error ? (
        <LoadError error={error} />
      ) : (
        <>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <div className="relative w-full max-w-md">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden
              />
              <Input
                type="search"
                aria-label="Search by club or person"
                placeholder="Search by club name or person name"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="h-11 pr-9 pl-9"
              />
              {query && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setQuery("")}
                  className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:bg-secondary"
                >
                  <X className="size-4" />
                </button>
              )}
            </div>
            <p className="text-sm text-muted-foreground">
              {query
                ? `${shown.length} of ${data.length} contacts`
                : `${data.length} ${data.length === 1 ? "contact" : "contacts"} · ${clubs.size} ${clubs.size === 1 ? "club" : "clubs"}`}
            </p>
          </div>

          <div className="mt-6">
            {data.length === 0 ? (
              <Empty>No contacts yet. Use “Add contact” to add the first one.</Empty>
            ) : shown.length === 0 ? (
              <Empty>No club or person matches “{query}”.</Empty>
            ) : (
              <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {shown.map((c) => (
                  <ContactCard key={c.id} contact={c} />
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function ContactCard({ contact: c }: { contact: ClubContact }) {
  const queryClient = useQueryClient();
  const whatsapp = whatsappOf(c);
  const clubFacebook = c.clubs?.facebook_url ?? c.club_facebook;
  const clubWebsite = c.clubs?.website_url ?? c.club_website;

  return (
    <li className="flex flex-col rounded-xl border border-border bg-card shadow-sm">
      <div className="flex items-start gap-3 border-b border-border p-5">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
          <Building2 className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-lg font-semibold text-navy">
            {clubFacebook && (c.clubs?.name ?? c.club_name) ? (
              <a
                href={webUrl(clubFacebook, true)}
                target="_blank"
                rel="noreferrer"
                className="hover:underline"
              >
                {c.clubs?.name ?? c.club_name}
              </a>
            ) : (
              c.clubs?.name || c.club_name || "No club name"
            )}
          </p>
          {(c.person_name || c.role) && (
            <p className="flex items-center gap-1.5 text-sm">
              <UserRound className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
              <span className="truncate">
                <span className="font-semibold">{c.person_name}</span>
                {c.person_name && c.role && " · "}
                <span className="text-muted-foreground">{c.role}</span>
              </span>
            </p>
          )}
        </div>
        <div className="flex shrink-0">
          <ContactDialog contact={c} />
          <Button
            size="sm"
            variant="ghost"
            className="text-destructive"
            aria-label={`Delete ${c.person_name ?? c.club_name ?? "contact"}`}
            onClick={async () => {
              const name = c.person_name ?? c.club_name ?? "this contact";
              if (!window.confirm(`Delete ${name}?`)) return;
              const { error } = await supabase.from("club_contacts").delete().eq("id", c.id);
              if (error) return toast.error(describeError(error));
              await queryClient.invalidateQueries({ queryKey: ["club-contacts"] });
              toast.success("Deleted");
            }}
          >
            <Trash2 aria-hidden />
          </Button>
        </div>
      </div>

      <dl className="flex-1 space-y-2.5 p-5 text-sm">
        {c.phone && (
          <Row icon={Phone} label="Phone">
            <a href={`tel:${c.phone.replace(/\s/g, "")}`} className="font-medium hover:underline">
              {c.phone}
            </a>
            <CopyButton value={c.phone} label="phone number" />
          </Row>
        )}
        {whatsapp && (
          <Row icon={MessageCircle} label="WhatsApp">
            <a
              href={whatsappUrl(whatsapp)}
              target="_blank"
              rel="noreferrer"
              className="font-medium text-emerald-700 hover:underline"
            >
              {whatsapp}
            </a>
            {c.whatsapp_same_as_phone && (
              <span className="text-xs text-muted-foreground">(same as phone)</span>
            )}
          </Row>
        )}
        {c.email && (
          <Row icon={Mail} label="Email">
            <a href={`mailto:${c.email}`} className="truncate font-medium hover:underline">
              {c.email}
            </a>
            <CopyButton value={c.email} label="email" />
          </Row>
        )}
        {c.facebook_id && (
          <Row icon={Facebook} label="Facebook">
            <a
              href={webUrl(c.facebook_id, true)}
              target="_blank"
              rel="noreferrer"
              className="truncate font-medium hover:underline"
            >
              {displayUrl(c.facebook_id)}
            </a>
          </Row>
        )}
        {(clubFacebook || clubWebsite) && (
          <div className="mt-3 flex flex-wrap gap-2 border-t border-border pt-3">
            {clubFacebook && (
              <a
                href={webUrl(clubFacebook, true)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1 text-xs font-semibold hover:bg-secondary/70"
              >
                <Facebook className="size-3.5" aria-hidden /> Club Facebook page
              </a>
            )}
            {clubWebsite && (
              <a
                href={webUrl(clubWebsite)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-secondary px-3 py-1 text-xs font-semibold hover:bg-secondary/70"
              >
                <Globe className="size-3.5 shrink-0" aria-hidden />
                <span className="truncate">{displayUrl(clubWebsite)}</span>
              </a>
            )}
          </div>
        )}
        {c.notes && (
          <p className="mt-2 rounded-lg bg-secondary/60 p-3 text-xs whitespace-pre-line text-muted-foreground">
            {c.notes}
          </p>
        )}
      </dl>
    </li>
  );
}

function Row({
  icon: Icon,
  label,
  children,
}: {
  icon: typeof Phone;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-2.5">
      <dt className="shrink-0">
        <Icon className="size-4 text-muted-foreground" aria-hidden />
        <span className="sr-only">{label}</span>
      </dt>
      <dd className="flex min-w-0 items-center gap-2">{children}</dd>
    </div>
  );
}

function CopyButton({ value, label }: { value: string; label: string }) {
  return (
    <button
      type="button"
      aria-label={`Copy ${label}`}
      title={`Copy ${label}`}
      onClick={async () => {
        if (await copyText(value)) toast.success("Copied");
      }}
      className="rounded p-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
    >
      <Copy className="size-3.5" />
    </button>
  );
}

const NEW_CLUB = "__new";

function ContactDialog({ contact }: { contact?: ClubContact }) {
  const queryClient = useQueryClient();
  const clubs = useClubs();
  const [clubChoice, setClubChoice] = useState(contact?.club_id ?? "");
  const [same, setSame] = useState(contact?.whatsapp_same_as_phone ?? false);
  const [phone, setPhone] = useState(contact?.phone ?? "");
  const [whatsapp, setWhatsapp] = useState(contact?.whatsapp ?? "");

  return (
    <FormDialog
      wide
      title={contact ? "Edit contact" : "Add contact"}
      description="Every field is optional. Fill in what you know."
      submitLabel={contact ? "Save" : "Add contact"}
      trigger={
        contact ? (
          <Button size="sm" variant="ghost" aria-label="Edit contact">
            <Pencil aria-hidden />
          </Button>
        ) : (
          <Button>
            <Plus aria-hidden /> Add contact
          </Button>
        )
      }
      onSubmit={async (data) => {
        const email = emptyToNull(data.get("email"));
        if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return "Check the email address.";
        let clubId = clubChoice && clubChoice !== NEW_CLUB ? clubChoice : null;
        if (clubChoice === NEW_CLUB) {
          const name = emptyToNull(data.get("new_club_name"));
          if (!name) return "Add the new club's name.";
          const { data: club, error: clubError } = await supabase
            .from("clubs")
            .insert({ name, facebook_url: emptyToNull(data.get("new_club_facebook")) })
            .select("id")
            .single();
          if (clubError)
            return clubError.code === "23505"
              ? "That club is already in the club list. Choose it from the list."
              : describeError(clubError);
          clubId = club.id;
        }
        const values = {
          club_id: clubId,
          // Kept for contacts saved before the club list; a chosen club replaces it.
          club_name: clubId ? null : contact?.club_id ? null : (contact?.club_name ?? null),
          role: emptyToNull(data.get("role")),
          person_name: emptyToNull(data.get("person_name")),
          phone: emptyToNull(phone),
          whatsapp_same_as_phone: same,
          whatsapp: same ? null : emptyToNull(whatsapp),
          email,
          facebook_id: emptyToNull(data.get("facebook_id")),
          club_facebook: clubId ? null : (contact?.club_facebook ?? null),
          club_website: clubId ? null : (contact?.club_website ?? null),
          notes: emptyToNull(data.get("notes")),
        };
        if (Object.entries(values).every(([k, v]) => k === "whatsapp_same_as_phone" || v === null))
          return "Fill in at least one field.";
        const { error } = contact
          ? await supabase.from("club_contacts").update(values).eq("id", contact.id)
          : await supabase.from("club_contacts").insert(values);
        if (error) return describeError(error);
        await queryClient.invalidateQueries({ queryKey: ["club-contacts"] });
        toast.success(contact ? "Saved" : "Contact added");
        if (!contact) setClubChoice("");
        return null;
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2 sm:col-span-2">
          <SelectField
            label="Club"
            name="club_choice"
            value={clubChoice}
            onChange={(e) => setClubChoice(e.target.value)}
            help="From the Club list tab. Its Facebook page and website show on the contact."
          >
            <option value="">
              {contact?.club_name && !contact.club_id
                ? `${contact.club_name} (not in the club list)`
                : "No club"}
            </option>
            {(clubs.data ?? []).map((club) => (
              <option key={club.id} value={club.id}>
                {club.name}
              </option>
            ))}
            <option value={NEW_CLUB}>+ New club…</option>
          </SelectField>
          {clubChoice === NEW_CLUB && (
            <div className="grid gap-3 rounded-lg border border-border bg-muted/30 p-3 sm:grid-cols-2">
              <Field label="New club name" name="new_club_name" required maxLength={150} />
              <Field
                label="Club Facebook page"
                name="new_club_facebook"
                maxLength={300}
                placeholder="facebook.com/…"
              />
              <p className="text-xs text-muted-foreground sm:col-span-2">
                It's added to the club list too.
              </p>
            </div>
          )}
        </div>
        <Field
          label="Person name"
          name="person_name"
          maxLength={150}
          defaultValue={contact?.person_name ?? ""}
        />
        <Field
          label="Role"
          name="role"
          maxLength={100}
          placeholder="e.g. Captain, Secretary"
          defaultValue={contact?.role ?? ""}
        />
        <Field
          label="Phone"
          name="phone"
          type="tel"
          maxLength={40}
          placeholder="+358 …"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
        />
        <div className="space-y-1.5">
          <Field
            label="WhatsApp"
            name="whatsapp"
            type="tel"
            maxLength={40}
            placeholder="+358 …"
            disabled={same}
            value={same ? phone : whatsapp}
            onChange={(e) => setWhatsapp(e.target.value)}
          />
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={same}
              onChange={(e) => setSame(e.target.checked)}
              className="size-4 accent-primary"
            />
            Same as phone
          </label>
        </div>
        <Field
          label="Email"
          name="email"
          type="email"
          maxLength={254}
          defaultValue={contact?.email ?? ""}
        />
        <Field
          label="Facebook ID or profile link"
          name="facebook_id"
          maxLength={300}
          defaultValue={contact?.facebook_id ?? ""}
        />
        <TextAreaField
          label="Notes"
          name="notes"
          rows={3}
          maxLength={2000}
          defaultValue={contact?.notes ?? ""}
          className="sm:col-span-2"
        />
      </div>
    </FormDialog>
  );
}

function ClubsTab() {
  const clubs = useClubs();
  const contacts = useContacts();
  const [query, setQuery] = useState("");
  if (clubs.isPending) return <Loading />;
  if (clubs.error) return <LoadError error={clubs.error} />;
  const count = new Map<string, number>();
  for (const c of contacts.data ?? [])
    if (c.club_id) count.set(c.club_id, (count.get(c.club_id) ?? 0) + 1);
  const q = query.trim().toLowerCase();
  const shown = clubs.data.filter((c) => !q || c.name.toLowerCase().includes(q));

  return (
    <div>
      <div className="mt-8 flex flex-wrap items-center gap-3">
        <div className="relative w-full max-w-md">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            type="search"
            aria-label="Search clubs"
            placeholder="Search clubs"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="h-11 pl-9"
          />
        </div>
        <p className="text-sm text-muted-foreground">
          {clubs.data.length} {clubs.data.length === 1 ? "club" : "clubs"}
        </p>
      </div>
      <div className="mt-6">
        {clubs.data.length === 0 ? (
          <Empty>No clubs yet. Use “Add club” to add the first one.</Empty>
        ) : shown.length === 0 ? (
          <Empty>No club matches “{query}”.</Empty>
        ) : (
          <ul className="divide-y divide-border rounded-xl border border-border bg-card shadow-sm">
            {shown.map((club) => (
              <ClubRow key={club.id} club={club} contacts={count.get(club.id) ?? 0} />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function ClubRow({ club, contacts }: { club: Club; contacts: number }) {
  const queryClient = useQueryClient();
  return (
    <li className="flex flex-wrap items-center gap-3 p-4">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
        <Building2 className="size-5" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        {club.facebook_url ? (
          <a
            href={webUrl(club.facebook_url, true)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 font-display text-lg font-semibold text-navy hover:underline"
          >
            {club.name}
            <Facebook className="size-4 text-[#1877F2]" aria-label="Facebook page" />
          </a>
        ) : (
          <p className="font-display text-lg font-semibold text-navy">{club.name}</p>
        )}
        <p className="flex flex-wrap gap-x-3 text-sm text-muted-foreground">
          <span>
            {contacts} {contacts === 1 ? "contact" : "contacts"}
          </span>
          {!club.facebook_url && <span>No Facebook page yet</span>}
          {club.website_url && (
            <a
              href={webUrl(club.website_url)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 hover:underline"
            >
              <Globe className="size-3.5" aria-hidden /> {displayUrl(club.website_url)}
            </a>
          )}
        </p>
        {club.notes && (
          <p className="mt-1 text-sm whitespace-pre-line text-muted-foreground">{club.notes}</p>
        )}
      </div>
      <div className="flex shrink-0">
        <ClubDialog club={club} />
        <Button
          size="sm"
          variant="ghost"
          className="text-destructive"
          aria-label={`Delete ${club.name}`}
          onClick={async () => {
            const note = contacts
              ? ` Its ${contacts} ${contacts === 1 ? "contact stays" : "contacts stay"}, without a club.`
              : "";
            if (!window.confirm(`Delete ${club.name} from the club list?${note}`)) return;
            const { error } = await supabase.from("clubs").delete().eq("id", club.id);
            if (error) return toast.error(describeError(error));
            await queryClient.invalidateQueries({ queryKey: ["club-contacts"] });
            toast.success("Deleted");
          }}
        >
          <Trash2 aria-hidden />
        </Button>
      </div>
    </li>
  );
}

function ClubDialog({ club }: { club?: Club }) {
  const queryClient = useQueryClient();
  return (
    <FormDialog
      title={club ? "Edit club" : "Add club"}
      description="Clubs in this list are used for the club name on contacts."
      submitLabel={club ? "Save" : "Add club"}
      trigger={
        club ? (
          <Button size="sm" variant="ghost" aria-label={`Edit ${club.name}`}>
            <Pencil aria-hidden />
          </Button>
        ) : (
          <Button>
            <Plus aria-hidden /> Add club
          </Button>
        )
      }
      onSubmit={async (data) => {
        const name = emptyToNull(data.get("name"));
        if (!name) return "Add the club name.";
        const values = {
          name,
          facebook_url: emptyToNull(data.get("facebook_url")),
          website_url: emptyToNull(data.get("website_url")),
          notes: emptyToNull(data.get("notes")),
        };
        const { error } = club
          ? await supabase.from("clubs").update(values).eq("id", club.id)
          : await supabase.from("clubs").insert(values);
        if (error)
          return error.code === "23505"
            ? "A club with this name is already in the list."
            : describeError(error);
        await queryClient.invalidateQueries({ queryKey: ["club-contacts"] });
        toast.success(club ? "Saved" : "Club added");
        return null;
      }}
    >
      <Field label="Club name" name="name" required maxLength={150} defaultValue={club?.name} />
      <Field
        label="Facebook page"
        name="facebook_url"
        maxLength={300}
        placeholder="facebook.com/…"
        defaultValue={club?.facebook_url ?? ""}
      />
      <Field
        label="Website (optional)"
        name="website_url"
        maxLength={300}
        placeholder="https://…"
        defaultValue={club?.website_url ?? ""}
      />
      <TextAreaField
        label="Notes (optional)"
        name="notes"
        rows={3}
        maxLength={2000}
        defaultValue={club?.notes ?? ""}
      />
    </FormDialog>
  );
}
