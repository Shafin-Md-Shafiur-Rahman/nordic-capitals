import { createFileRoute } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";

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

const contactCard =
  "group relative flex flex-col gap-5 overflow-hidden rounded-xl border border-border bg-card p-6 shadow-card transition-all focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring";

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

      <div className="mx-auto max-w-6xl px-4 pt-10 pb-24">
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {rows.map(({ key, label, text, href, icon: Icon }) => {
            const inner = (
              <>
                <span
                  aria-hidden
                  className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-navy via-primary to-sky opacity-0 transition-opacity group-hover:opacity-100"
                />
                <div className="flex items-start justify-between gap-3">
                  <span className="flex size-12 items-center justify-center rounded-xl bg-navy text-gold shadow-sm">
                    <Icon className="size-5" aria-hidden />
                  </span>
                  {href && (
                    <ArrowUpRight
                      className="size-5 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-primary"
                      aria-hidden
                    />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                    {label}
                  </p>
                  <p className="mt-1.5 font-display text-xl font-semibold break-words text-navy group-hover:text-primary sm:text-2xl">
                    {text}
                  </p>
                </div>
              </>
            );
            return (
              <li key={key} className="flex">
                {href ? (
                  <a
                    href={href}
                    className={`${contactCard} w-full hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-lg`}
                    {...(href.startsWith("http") ? { target: "_blank", rel: "noreferrer" } : {})}
                  >
                    {inner}
                  </a>
                ) : (
                  <div className={`${contactCard} w-full`}>{inner}</div>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
