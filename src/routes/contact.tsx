import { createFileRoute } from "@tanstack/react-router";

import { ContactForm } from "@/components/site/ContactForm";
import { PageHeader } from "@/components/site/ui";
import { clubContactRows } from "@/components/site/ClubContactList";
import { clubContact, useClubProfile } from "@/lib/club-profile";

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
  const rows = useRows();
  return (
    <div>
      <PageHeader title="Contact">
        Want to play, support the club or work with us? Get in touch and a board member will reply.
      </PageHeader>
      <div className="mx-auto max-w-6xl px-4 pt-10 pb-24">
        <ContactPanel rows={rows} />
      </div>
    </div>
  );
}

/** One cream panel: the club's details as a list beside the form. */
function ContactPanel({ rows }: { rows: ReturnType<typeof useRows> }) {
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
