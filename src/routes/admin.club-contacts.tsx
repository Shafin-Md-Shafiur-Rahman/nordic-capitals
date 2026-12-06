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
  TextAreaField,
} from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { describeError, emptyToNull, unwrap } from "@/lib/admin";
import { whatsappUrl } from "@/lib/site-content";
import { copyText } from "@/lib/utils";

type ClubContact = Tables<"club_contacts">;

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
          .select("*")
          .order("club_name", { nullsFirst: false })
          .order("person_name"),
      ),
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
    <div className="max-w-6xl">
      <PageHeader
        title="Club communication"
        description="Contact details of people at other clubs, leagues and venues. Only admins can see this page."
        actions={<ContactDialog />}
      />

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

  return (
    <li className="flex flex-col rounded-xl border border-border bg-card shadow-sm">
      <div className="flex items-start gap-3 border-b border-border p-5">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
          <Building2 className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-lg font-semibold text-navy">
            {c.club_name || "No club name"}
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
        {(c.club_facebook || c.club_website) && (
          <div className="mt-3 flex flex-wrap gap-2 border-t border-border pt-3">
            {c.club_facebook && (
              <a
                href={webUrl(c.club_facebook, true)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1 text-xs font-semibold hover:bg-secondary/70"
              >
                <Facebook className="size-3.5" aria-hidden /> Club Facebook page
              </a>
            )}
            {c.club_website && (
              <a
                href={webUrl(c.club_website)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-secondary px-3 py-1 text-xs font-semibold hover:bg-secondary/70"
              >
                <Globe className="size-3.5 shrink-0" aria-hidden />
                <span className="truncate">{displayUrl(c.club_website)}</span>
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

function ContactDialog({ contact }: { contact?: ClubContact }) {
  const queryClient = useQueryClient();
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
        const values = {
          club_name: emptyToNull(data.get("club_name")),
          role: emptyToNull(data.get("role")),
          person_name: emptyToNull(data.get("person_name")),
          phone: emptyToNull(phone),
          whatsapp_same_as_phone: same,
          whatsapp: same ? null : emptyToNull(whatsapp),
          email,
          facebook_id: emptyToNull(data.get("facebook_id")),
          club_facebook: emptyToNull(data.get("club_facebook")),
          club_website: emptyToNull(data.get("club_website")),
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
        return null;
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Club name"
          name="club_name"
          maxLength={150}
          defaultValue={contact?.club_name ?? ""}
          className="sm:col-span-2"
        />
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
        <Field
          label="Club Facebook page"
          name="club_facebook"
          maxLength={300}
          placeholder="facebook.com/…"
          defaultValue={contact?.club_facebook ?? ""}
        />
        <Field
          label="Club website"
          name="club_website"
          maxLength={300}
          placeholder="https://…"
          defaultValue={contact?.club_website ?? ""}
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
