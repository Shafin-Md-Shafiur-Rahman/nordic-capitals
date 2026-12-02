import { createFileRoute } from "@tanstack/react-router";

import { ContactList } from "@/components/site/ContactIcons";
import { Initials } from "@/components/site/Initials";
import { PartnerList } from "@/components/site/PartnerList";
import { PageHeader, SectionHeading } from "@/components/site/ui";
import { club, honours } from "@/lib/club-data";
import { useClubProfile } from "@/lib/club-profile";
import { groupByHierarchy } from "@/lib/management";
import { leadershipLabels, playingRoleLabels, squadPhotoUrl } from "@/lib/players";
import {
  managementQuery,
  partnersQuery,
  siteMediaUrl,
  squadQuery,
  type ManagementMember,
  type SquadPlayer,
} from "@/lib/site-content";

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
    const [management, partners, squad] = await Promise.all([
      context.queryClient.fetchQuery(managementQuery),
      context.queryClient.fetchQuery(partnersQuery),
      context.queryClient.fetchQuery(squadQuery),
    ]);
    return { management, partners, squad };
  },
  component: AboutPage,
});

function AboutPage() {
  const { management, partners, squad } = Route.useLoaderData();
  const squadById = new Map(squad.map((p) => [p.player_id, p]));
  const tiers = groupByHierarchy(management);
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

        {tiers.length > 0 && (
          <section className="mt-20">
            <SectionHeading title="Management" count={management.length} />
            {tiers.map(({ tier, members }, index) =>
              index === 0 && tier.key === "president" ? (
                <div key={tier.key} className="mt-10 space-y-10">
                  {members.map((member) => (
                    <FeaturedMember
                      key={member.id}
                      member={member}
                      player={member.player_id ? squadById.get(member.player_id) : undefined}
                    />
                  ))}
                </div>
              ) : (
                <div key={tier.key} className="mt-14">
                  <h3 className="text-2xl text-navy">{tier.heading}</h3>
                  <ul className="mt-5 grid gap-x-6 gap-y-10 min-[480px]:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                    {members.map((member) => (
                      <MemberCard
                        key={member.id}
                        member={member}
                        player={member.player_id ? squadById.get(member.player_id) : undefined}
                      />
                    ))}
                  </ul>
                </div>
              ),
            )}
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

/** Board photo, or the linked player's profile photo, or initials. */
function memberPhotoUrl(member: ManagementMember, player?: SquadPlayer) {
  return (
    siteMediaUrl(member.photo_path) ??
    squadPhotoUrl(member.player_photo_path) ??
    squadPhotoUrl(player?.photo_path)
  );
}

/** "Captain, batsman" for a board member who is also in the squad. */
function playerLine(player?: SquadPlayer) {
  if (!player) return null;
  const parts = [
    player.leadership && leadershipLabels[player.leadership],
    player.playing_role && playingRoleLabels[player.playing_role],
  ].filter(Boolean) as string[];
  if (parts.length === 0) return null;
  const text = parts.join(", ").toLowerCase();
  return `Also plays: ${text}`;
}

function FeaturedMember({ member, player }: { member: ManagementMember; player?: SquadPlayer }) {
  const photo = memberPhotoUrl(member, player);
  const plays = playerLine(player);
  return (
    <article className="grid items-center gap-6 border-l-4 border-gold bg-card p-5 ring-1 ring-border sm:grid-cols-[auto_1fr] sm:gap-8 sm:py-8 sm:pr-6 sm:pl-8">
      {photo ? (
        <img
          src={photo}
          alt=""
          className="aspect-square w-full rounded-md object-cover sm:size-48"
        />
      ) : (
        <Initials
          name={member.name}
          className="aspect-square w-full rounded-md text-6xl sm:size-48 sm:text-5xl"
        />
      )}
      <div>
        <p className="text-lg text-muted-foreground">{member.role}</p>
        <h3 className="mt-1 text-[clamp(2.25rem,5vw,3.25rem)] text-navy">{member.name}</h3>
        {plays && <p className="mt-2 text-muted-foreground">{plays}</p>}
        <ContactList {...member} className="mt-5" />
      </div>
    </article>
  );
}

function MemberCard({ member, player }: { member: ManagementMember; player?: SquadPlayer }) {
  const photo = memberPhotoUrl(member, player);
  const plays = playerLine(player);
  return (
    <li>
      {photo ? (
        <img
          src={photo}
          alt=""
          loading="lazy"
          className="aspect-square w-full rounded-md object-cover"
        />
      ) : (
        <Initials
          name={member.name}
          className="aspect-square w-full rounded-md text-[clamp(1.75rem,5vw,2.75rem)] text-navy/70"
        />
      )}
      <p className="mt-3 text-sm text-muted-foreground">{member.role}</p>
      <p className="font-display text-2xl leading-tight font-semibold text-navy">{member.name}</p>
      {plays && <p className="mt-1 text-sm text-muted-foreground">{plays}</p>}
      <ContactList {...member} className="mt-3" />
    </li>
  );
}
