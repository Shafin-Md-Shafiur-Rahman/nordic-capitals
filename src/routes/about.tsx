import { createFileRoute } from "@tanstack/react-router";

import { ContactIcons, MemberPhoto } from "@/components/site/ContactIcons";
import { PartnerList } from "@/components/site/PartnerList";
import { PageHeader, SectionHeading } from "@/components/site/ui";
import { club, honours } from "@/lib/club-data";
import { useClubProfile } from "@/lib/club-profile";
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
  const profile = useClubProfile();
  return (
    <div>
      <PageHeader title="The club">
        A cricket family from the Finland–Bangladesh community, founded on {club.foundedLabel}.
      </PageHeader>

      <div className="mx-auto max-w-6xl px-4 pb-24">
        <div className="mt-16 grid gap-12 lg:grid-cols-[1.5fr_1fr]">
          <div className="max-w-2xl space-y-5 text-lg leading-relaxed text-muted-foreground">
            <p>
              Nordic Capitals is more than a cricket team. It brings together cricket lovers from
              the Finland–Bangladesh community to play with passion, respect the game and grow
              together.
            </p>
            <p>
              In its first season the club finished runner-up at the {honours[0].event}, then kept
              playing indoors through the Finnish winter. Off the field, members come together for
              events like the Nordic Fall Soiree.
            </p>
          </div>
          <ul className="border-l-4 border-gold pl-6">
            {club.motto.map((line) => (
              <li
                key={line}
                className="font-display text-[clamp(2.5rem,5vw,3.5rem)] leading-[1.05] font-semibold text-navy"
              >
                {line}
              </li>
            ))}
          </ul>
        </div>

        {profile?.bannerUrl && (
          <img
            src={profile.bannerUrl}
            alt={`${profile.clubName} banner`}
            className="mt-16 aspect-[21/8] w-full rounded-md object-cover"
          />
        )}

        {management.length > 0 && (
          <section className="mt-20">
            <SectionHeading title="Management" count={management.length} />
            <ul className="grid sm:grid-cols-2 lg:grid-cols-3">
              {management.map((member) => (
                <li key={member.id} className="flex gap-4 border-b border-border py-6 sm:pr-6">
                  <MemberPhoto name={member.name} photo_path={member.photo_path} />
                  <div className="min-w-0">
                    <p className="text-sm text-muted-foreground">{member.role}</p>
                    <p className="font-display text-2xl leading-tight font-semibold text-navy">
                      {member.name}
                    </p>
                    <ContactIcons {...member} className="mt-3" />
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        {partners.length > 0 && (
          <section className="mt-20">
            <SectionHeading title="Media partners" />
            <PartnerList partners={partners} className="mt-8" />
          </section>
        )}
      </div>
    </div>
  );
}
