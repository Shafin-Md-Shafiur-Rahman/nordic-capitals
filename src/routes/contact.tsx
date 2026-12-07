import { createFileRoute } from "@tanstack/react-router";
import { ArrowUpRight, MessageSquareText } from "lucide-react";

import { ContactForm } from "@/components/site/ContactForm";
import { PageHeader } from "@/components/site/ui";
import { clubContactRows } from "@/components/site/ClubContactList";
import { clubContact, useClubProfile } from "@/lib/club-profile";
import { cn } from "@/lib/utils";

const title = "Contact — Nordic Capitals Cricket Club";
const description =
  "Contact Nordic Capitals about playing, joining the club, partnerships or media enquiries.";

export const Route = createFileRoute("/contact")({
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
    ],
  }),
  component: ContactPage,
});

type Row = ReturnType<typeof clubContactRows>[number];

/** Which layout the page uses: "split", "cards" or "panel". */
type ContactLayout = "split" | "cards" | "panel";
const LAYOUT: ContactLayout = "split";

function useRows() {
  // Business ID and founding date read better without the repeated label here.
  return clubContactRows(clubContact(useClubProfile())).map((row) =>
    row.key === "business" && row.text.startsWith("Business ID ")
      ? { ...row, text: row.text.slice("Business ID ".length) }
      : row.key === "founded" && row.text.startsWith("Founded ")
        ? { ...row, text: row.text.slice("Founded ".length) }
        : row,
  );
}

function ContactPage() {
  return <ContactView layout={LAYOUT} />;
}

function ContactView({ layout }: { layout: ContactLayout }) {
  const rows = useRows();
  return (
    <div>
      <PageHeader title="Contact">
        Want to play, support the club or work with us? Get in touch and a board member will reply.
      </PageHeader>
      <div className="mx-auto max-w-6xl px-4 pt-10 pb-24">
        {layout === "split" ? (
          <SplitLayout rows={rows} />
        ) : layout === "cards" ? (
          <CardsLayout rows={rows} />
        ) : (
          <PanelLayout rows={rows} />
        )}
      </div>
    </div>
  );
}

/** One contact detail: soft icon, small label, value; a link when it has one. */
function DetailCard({ row, className }: { row: Row; className?: string }) {
  const { label, text, href, icon: Icon } = row;
  const inner = (
    <>
      <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-gold/15 text-amber-700">
        <Icon className="size-5" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-xs font-semibold tracking-wider text-muted-foreground uppercase">
          {label}
        </span>
        <span className="mt-0.5 block font-semibold break-words text-navy group-hover:text-primary">
          {text}
        </span>
      </span>
      {href && (
        <ArrowUpRight
          className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-primary"
          aria-hidden
        />
      )}
    </>
  );
  const base = cn(
    "group flex items-center gap-4 rounded-xl border border-border bg-card p-4 shadow-sm transition",
    className,
  );
  return href ? (
    <a
      href={href}
      className={cn(base, "hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md")}
      {...(href.startsWith("http") ? { target: "_blank", rel: "noreferrer" } : {})}
    >
      {inner}
    </a>
  ) : (
    <div className={base}>{inner}</div>
  );
}

function FormCard({ className }: { className?: string }) {
  return (
    <section
      aria-labelledby="contact-form-title"
      className={cn(
        "relative rounded-xl border border-t-4 border-border border-t-gold bg-card p-6 shadow-sm sm:p-8",
        className,
      )}
    >
      <h2 id="contact-form-title" className="flex items-center gap-2 text-3xl text-navy">
        <MessageSquareText className="size-6 text-amber-600" aria-hidden /> Send us a message
      </h2>
      <p className="mt-1 mb-6 text-muted-foreground">
        Questions about playing, joining or partnering? We reply by email.
      </p>
      <ContactForm />
    </section>
  );
}

/** A: details on the left, form on the right. */
function SplitLayout({ rows }: { rows: Row[] }) {
  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <div>
        <h2 className="text-3xl text-navy">Reach us</h2>
        <ul className="mt-4 space-y-3">
          {rows.map((row) => (
            <li key={row.key}>
              <DetailCard row={row} />
            </li>
          ))}
        </ul>
      </div>
      <FormCard />
    </div>
  );
}

/** B: a grid of detail cards, the form underneath across the page. */
function CardsLayout({ rows }: { rows: Row[] }) {
  return (
    <>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {rows.map((row) => (
          <li key={row.key} className="flex">
            <DetailCard row={row} className="w-full flex-col items-start p-5" />
          </li>
        ))}
      </ul>
      <FormCard className="mx-auto mt-10 max-w-3xl" />
    </>
  );
}

/** C: one cream panel: the details as a list beside the form. */
function PanelLayout({ rows }: { rows: Row[] }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm lg:grid lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <div className="bg-[#faf6ec] p-6 sm:p-8">
        <h2 className="text-3xl text-navy">Reach us</h2>
        <p className="mt-1 text-muted-foreground">Or send a message with the form.</p>
        <ul className="mt-6 divide-y divide-[#ece3cc]">
          {rows.map(({ key, label, text, href, icon: Icon }) => (
            <li key={key} className="flex items-center gap-3 py-3">
              <Icon className="size-5 shrink-0 text-amber-700" aria-hidden />
              <span className="min-w-0">
                <span className="block text-xs text-muted-foreground">{label}</span>
                {href ? (
                  <a
                    href={href}
                    className="font-semibold break-words text-navy underline-offset-4 hover:underline"
                    {...(href.startsWith("http") ? { target: "_blank", rel: "noreferrer" } : {})}
                  >
                    {text}
                  </a>
                ) : (
                  <span className="font-semibold break-words text-navy">{text}</span>
                )}
              </span>
            </li>
          ))}
        </ul>
      </div>
      <div className="p-6 sm:p-8">
        <h2 className="text-3xl text-navy">Send us a message</h2>
        <p className="mt-1 mb-6 text-muted-foreground">We reply by email.</p>
        <ContactForm />
      </div>
    </div>
  );
}
