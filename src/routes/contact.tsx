import { createFileRoute } from "@tanstack/react-router";
import { Mail } from "lucide-react";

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

function ContactPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-16">
      <h1 className="text-4xl text-navy sm:text-5xl">Contact</h1>
      <p className="mt-4 text-lg text-muted-foreground">
        Want to play, support the club or work with us? Get in touch.
      </p>

      <div className="mt-10 grid gap-4 sm:grid-cols-2">
        <a
          href={`mailto:${club.email}`}
          className="group rounded-xl border border-border bg-card shadow-card p-6 transition-colors hover:border-primary focus-visible:outline-2 focus-visible:outline-ring"
        >
          <Mail className="size-6 text-primary" aria-hidden />
          <p className="mt-4 font-display text-2xl text-navy">Email</p>
          <p className="mt-1 break-all text-muted-foreground group-hover:text-primary">
            {club.email}
          </p>
        </a>
        <a
          href={club.facebook}
          target="_blank"
          rel="noreferrer"
          className="group rounded-xl border border-border bg-card shadow-card p-6 transition-colors hover:border-primary focus-visible:outline-2 focus-visible:outline-ring"
        >
          <span
            aria-hidden
            className="flex size-6 items-center justify-center rounded bg-primary text-sm font-bold text-primary-foreground"
          >
            f
          </span>
          <p className="mt-4 font-display text-2xl text-navy">Facebook</p>
          <p className="mt-1 text-muted-foreground group-hover:text-primary">
            Message the club or follow match updates
          </p>
        </a>
      </div>
    </div>
  );
}
