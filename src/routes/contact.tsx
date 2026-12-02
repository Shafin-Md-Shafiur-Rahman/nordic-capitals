import { createFileRoute } from "@tanstack/react-router";
import { Mail } from "lucide-react";

import { PageHeader } from "@/components/site/ui";
import { club } from "@/lib/club-data";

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
  "group grid gap-1 border-b border-border py-7 transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring sm:grid-cols-[11rem_1fr] sm:items-baseline";

function ContactPage() {
  return (
    <div>
      <PageHeader title="Contact">
        Want to play, support the club or work with us? Get in touch and a board member will reply.
      </PageHeader>

      <div className="mx-auto max-w-6xl px-4 pt-8 pb-24">
        <a href={`mailto:${club.email}`} className={contactRow}>
          <span className="flex items-center gap-2 font-medium text-muted-foreground">
            <Mail className="size-4" aria-hidden />
            Email
          </span>
          <span className="font-display text-[clamp(1.75rem,4vw,2.5rem)] font-semibold break-all text-navy group-hover:text-primary">
            {club.email}
          </span>
        </a>
        <a href={club.facebook} target="_blank" rel="noreferrer" className={contactRow}>
          <span className="font-medium text-muted-foreground">Facebook</span>
          <span>
            <span className="block font-display text-[clamp(1.75rem,4vw,2.5rem)] font-semibold text-navy group-hover:text-primary">
              facebook.com/nordic.capitals
            </span>
            <span className="text-muted-foreground">Message the club or follow match updates</span>
          </span>
        </a>
      </div>
    </div>
  );
}
