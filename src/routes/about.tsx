import { createFileRoute } from "@tanstack/react-router";

import { ClubContactList } from "@/components/site/ClubContactList";
import { ContactList } from "@/components/site/ContactIcons";
import { Initials } from "@/components/site/Initials";
import { PartnerList } from "@/components/site/PartnerList";
import { PageHeader, SectionHeading } from "@/components/site/ui";
import { club, honours } from "@/lib/club-data";
import { clubContact, formatFounded, useClubProfile } from "@/lib/club-profile";
import { groupByHierarchy } from "@/lib/management";
import { leadershipLabels, playingRoleLabels, squadPhotoUrl } from "@/lib/players";
import {
  managementQuery,
  partnersQuery,
  sponsorsQuery,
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
    const [management, partners, squad, sponsors] = await Promise.all([
      context.queryClient.fetchQuery(managementQuery),
      context.queryClient.fetchQuery(partnersQuery),
      context.queryClient.fetchQuery(squadQuery),
      context.queryClient.fetchQuery(sponsorsQuery),
    ]);
    return { management, partners, squad, sponsors };
  },
  component: AboutPage,
});

function AboutPage() {
  const { management, partners, squad, sponsors } = Route.useLoaderData();
  const squadById = new Map(squad.map((p) => [p.player_id, p]));
  const tiers = groupByHierarchy(management);
  // A player can hold several roles; each card mentions the others.
  const otherRolesOf = (member: ManagementMember) =>
    member.player_id
      ? management
          .filter((m) => m.player_id === member.player_id && m.id !== member.id)
          .map((m) => m.role)
      : [];
  const profile = useClubProfile();
  const contact = clubContact(profile);
  return (
    <div>
      <PageHeader title="The club">
        A cricket family from the Finland–Bangladesh community
        {contact.foundedOn ? `, founded on ${formatFounded(contact.foundedOn)}` : ""}.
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
          <div>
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
            <ClubContactList contact={contact} className="mt-8 text-base" />
          </div>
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
                <div key={tier.key} className="mt-8 space-y-8">
                  {members.map((member) => (
                    <FeaturedMember
                      key={member.id}
                      member={member}
                      player={member.player_id ? squadById.get(member.player_id) : undefined}
                      otherRoles={otherRolesOf(member)}
                      logoUrl={profile?.logoUrl}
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
                        otherRoles={otherRolesOf(member)}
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

        {sponsors.length > 0 && (
          <section className="mt-20">
            <SectionHeading title="Sponsorship" />
            <PartnerList partners={sponsors} className="mt-8" />
          </section>
        )}
      </div>
    </div>
  );
}

/** Board photo, or the linked player's profile photo, or initials. */
function memberPhotoUrl(member: ManagementMember, player?: SquadPlayer) {
  // Hidden by an admin: initials, not even the squad photo.
  if (member.photo_hidden) return null;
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

function FeaturedMember({
  member,
  player,
  otherRoles,
  logoUrl,
}: {
  member: ManagementMember;
  player?: SquadPlayer;
  otherRoles: string[];
  logoUrl: string | null | undefined;
}) {
  const photo = memberPhotoUrl(member, player);
  const plays = playerLine(player);
  return (
    <article className="relative isolate grid items-center gap-6 overflow-hidden rounded-md border-l-[6px] border-gold bg-[#04102e] p-5 text-white sm:grid-cols-[auto_1fr] sm:gap-10 sm:p-8 lg:p-10">
      {logoUrl && (
        <img
          src={logoUrl}
          alt=""
          aria-hidden
          className="pointer-events-none absolute -right-16 -bottom-20 -z-10 size-80 opacity-[0.07] sm:size-[26rem]"
        />
      )}
      {photo ? (
        <img
          src={photo}
          alt=""
          className="aspect-square w-full rounded-md object-cover ring-4 ring-white/10 sm:size-56 lg:size-64"
        />
      ) : (
        <Initials
          name={member.name}
          className="aspect-square w-full rounded-md text-6xl sm:size-56 lg:size-64"
        />
      )}
      <div className="min-w-0">
        <p className="font-display text-2xl font-semibold text-gold">{member.role}</p>
        <h3 className="mt-2 text-[clamp(2.5rem,6vw,4.25rem)] leading-[0.95] font-bold break-words text-white">
          {member.name}
        </h3>
        {(otherRoles.length > 0 || plays) && (
          <p className="mt-3 text-white/70">
            {[otherRoles.length > 0 && `Also ${otherRoles.join(", ")}`, plays]
              .filter(Boolean)
              .join(". ")}
          </p>
        )}
        <ContactList {...member} onDark className="mt-6" />
      </div>
    </article>
  );
}

function MemberCard({
  member,
  player,
  otherRoles,
}: {
  member: ManagementMember;
  player?: SquadPlayer;
  otherRoles: string[];
}) {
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
      {otherRoles.length > 0 && (
        <p className="mt-1 text-sm text-muted-foreground">Also {otherRoles.join(", ")}</p>
      )}
      {plays && <p className="mt-1 text-sm text-muted-foreground">{plays}</p>}
      <ContactList {...member} className="mt-3" />
    </li>
  );
}
