import { createFileRoute } from "@tanstack/react-router";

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

const contactRow =
  "group grid gap-1 border-b border-border py-7 transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring sm:grid-cols-[13rem_1fr] sm:items-center";

function ContactPage() {
  // Business ID and founding date read better without the repeated label here.
  const rows = clubContactRows(clubContact(useClubProfile())).map((row) =>
    row.key === "business" && row.text.startsWith("Business ID ")
      ? { ...row, text: row.text.slice("Business ID ".length) }
      : row.key === "founded" && row.text.startsWith("Founded ")
        ? { ...row, text: row.text.slice("Founded ".length) }
        : row,
  );
  return (
    <div>
      <PageHeader title="Contact">
        Want to play, support the club or work with us? Get in touch and a board member will reply.
      </PageHeader>

      <div className="mx-auto max-w-6xl px-4 pt-8 pb-24">
        {rows.map(({ key, label, text, href, icon: Icon }) => {
          const inner = (
            <>
              <span className="flex items-center gap-2.5 font-medium text-muted-foreground">
                <span className="flex size-9 items-center justify-center rounded-full bg-secondary text-navy">
                  <Icon className="size-4" aria-hidden />
                </span>
                {label}
              </span>
              <span className="font-display text-[clamp(1.5rem,4vw,2.25rem)] font-semibold break-all text-navy group-hover:text-primary">
                {text}
              </span>
            </>
          );
          return href ? (
            <a
              key={key}
              href={href}
              className={contactRow}
              {...(href.startsWith("http") ? { target: "_blank", rel: "noreferrer" } : {})}
            >
              {inner}
            </a>
          ) : (
            <div key={key} className={contactRow}>
              {inner}
            </div>
          );
        })}
      </div>
    </div>
  );
}
