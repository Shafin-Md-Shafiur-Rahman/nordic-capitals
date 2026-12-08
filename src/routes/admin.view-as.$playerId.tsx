import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  BarChart3,
  CalendarDays,
  Eye,
  Home,
  ListTodo,
  Receipt,
  UserRound,
  Wallet,
} from "lucide-react";
import { useState } from "react";

import { LoadError, Loading, ModuleOnly } from "@/components/admin/ui";
import { ReferenceLine } from "@/components/ReferenceLine";
import { Initials } from "@/components/site/Initials";
import { leadershipLabels, playingRoleLabels, squadPhotoUrl } from "@/lib/players";
import { myPlayerQuery } from "@/lib/portal";
import { PortalSubjectProvider } from "@/lib/portal-subject";
import { PlayerPerformance } from "@/components/performance";
import { PortalExpenses } from "@/routes/portal.expenses";
import { PortalHome } from "@/routes/portal.index";
import { MatchesPage } from "@/routes/portal.matches";
import { TodoPage } from "@/routes/portal.todo";
import { PaymentsPage } from "@/routes/portal.payments";
import { ProfilePage } from "@/routes/portal.profile";

// "View as player": the player's own page, read-only, inside the dashboard.
// The admin stays signed in as themselves and can't change anything here.
export const Route = createFileRoute("/admin/view-as/$playerId")({
  component: () => (
    <ModuleOnly module="players">
      <ViewAsPlayer />
    </ModuleOnly>
  ),
});

const tabs = [
  { key: "home", label: "Home", icon: Home },
  { key: "matches", label: "Matches", icon: CalendarDays },
  { key: "todo", label: "To do", icon: ListTodo },
  { key: "performance", label: "Performance", icon: BarChart3 },
  { key: "profile", label: "Profile", icon: UserRound },
  { key: "payments", label: "Payments", icon: Wallet },
  { key: "expenses", label: "Expenses", icon: Receipt },
] as const;

type Tab = (typeof tabs)[number]["key"];

function ViewAsPlayer() {
  const { playerId } = Route.useParams();
  const { data: player, isPending, error } = useQuery(myPlayerQuery(playerId));
  const [tab, setTab] = useState<Tab>("home");

  if (isPending) return <Loading />;
  if (error) return <LoadError error={error} />;
  if (!player) return <p>This player doesn't exist or was removed.</p>;

  const name = `${player.first_name} ${player.last_name}`;
  const photo = squadPhotoUrl(player.photo_path);
  const details = [
    player.leadership && leadershipLabels[player.leadership],
    player.playing_role && playingRoleLabels[player.playing_role],
  ].filter(Boolean);

  return (
    <div className="max-w-5xl">
      <div
        role="status"
        className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-gold/60 bg-gold/15 px-4 py-3 text-sm"
      >
        <p className="flex items-center gap-2 font-semibold text-navy">
          <Eye className="size-4" aria-hidden />
          Viewing {name}'s player page. Read-only preview: nothing can be changed here.
        </p>
        <Link
          to="/admin/players/$playerId"
          params={{ playerId }}
          className="inline-flex items-center gap-1 font-semibold underline underline-offset-4"
        >
          <ArrowLeft className="size-4" aria-hidden /> Back to the player
        </Link>
      </div>

      <div className="mt-4 rounded-md bg-[#04102e] p-6 text-white sm:p-8">
        <div className="flex min-w-0 items-center gap-5">
          {photo ? (
            <img
              src={photo}
              alt=""
              className="size-20 shrink-0 rounded-full object-cover ring-4 ring-white/25 sm:size-24"
            />
          ) : (
            <Initials name={name} className="size-20 text-3xl ring-4 ring-white/25 sm:size-24" />
          )}
          <div className="min-w-0">
            <p className="text-sm font-medium text-sky">Welcome back</p>
            <h1 className="truncate text-3xl text-white sm:text-4xl">{name}</h1>
            {details.length > 0 && (
              <p className="truncate text-sm text-white/70">{details.join(", ")}</p>
            )}
            <ReferenceLine reference={player.reference_number} />
          </div>
        </div>
      </div>

      <div
        role="tablist"
        aria-label="Player page"
        className="mt-6 inline-flex flex-wrap gap-1 rounded-xl bg-muted p-1 ring-1 ring-border"
      >
        {tabs.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${tab === key ? "bg-card text-navy shadow-card" : "text-muted-foreground hover:text-navy"}`}
          >
            <Icon className="size-4" aria-hidden /> {label}
          </button>
        ))}
      </div>

      <div className="mt-8">
        <PortalSubjectProvider value={{ playerId, userId: null, readOnly: true, can: () => true }}>
          {tab === "home" && <PortalHome />}
          {tab === "matches" && <MatchesPage />}
          {tab === "todo" && <TodoPage />}
          {tab === "performance" && <PlayerPerformance playerId={playerId} />}
          {tab === "profile" && <ProfilePage />}
          {tab === "payments" && <PaymentsPage />}
          {tab === "expenses" && <PortalExpenses />}
        </PortalSubjectProvider>
      </div>
    </div>
  );
}
