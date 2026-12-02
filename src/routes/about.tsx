import { createFileRoute } from "@tanstack/react-router";

import { ContactIcons, MemberPhoto } from "@/components/site/ContactIcons";
import { PartnerList } from "@/components/site/PartnerList";
import { club, honours } from "@/lib/club-data";
import { managementQuery, partnersQuery } from "@/lib/site-content";

const title = "The Club — Nordic Capitals Cricket Club";
const description =
  "About Nordic Capitals: a cricket club from Finland's Bangladeshi community, founded in 2026, and its 2027 managing board.";

export const Route = createFileRoute("/about")({
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
    ],
  }),
  loader: async ({ context }) => {
    const [management, partners] = await Promise.all([
      context.queryClient.fetchQuery(managementQuery),
      context.queryClient.fetchQuery(partnersQuery),
    ]);
    return { management, partners };
  },
  component: AboutPage,
});

function AboutPage() {
  const { management, partners } = Route.useLoaderData();
  return (
    <div className="mx-auto max-w-5xl px-4 py-16">
      <h1 className="text-4xl text-navy sm:text-5xl">The club</h1>
      <div className="mt-8 grid gap-10 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-5 text-lg text-muted-foreground">
          <p>
            Nordic Capitals is more than a cricket team. It's a family of cricket lovers from the
            Finland–Bangladesh community, founded on {club.foundedLabel}.
          </p>
          <p>
            In its first season the club finished runner-up at the {honours[0].event}, then kept
            playing indoors through the Finnish winter. Off the field, members come together for
            events like the Nordic Fall Soiree.
          </p>
        </div>
        <ul className="rounded-xl bg-navy p-7 text-white">
          {club.motto.map((line) => (
            <li key={line} className="font-display text-4xl leading-tight">
              {line}
            </li>
          ))}
        </ul>
      </div>

      {management.length > 0 && (
        <section className="mt-16">
          <h2 className="border-b-4 border-navy pb-2 text-3xl text-navy">Management</h2>
          <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {management.map((member) => (
              <li
                key={member.id}
                className="flex gap-4 rounded-xl border border-border border-t-4 border-t-sky bg-card shadow-card transition-all hover:-translate-y-0.5 hover:shadow-lg p-4"
              >
                <MemberPhoto name={member.name} photo_path={member.photo_path} />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-primary">{member.role}</p>
                  <p className="font-semibold text-navy">{member.name}</p>
                  <ContactIcons {...member} className="mt-3" />
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {partners.length > 0 && (
        <section className="mt-16">
          <h2 className="text-2xl text-navy">Media partners</h2>
          <PartnerList partners={partners} className="mt-4" />
        </section>
      )}
    </div>
  );
}
