import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useRouteContext } from "@tanstack/react-router";
import { BellRing, Cake, Clock, PartyPopper, Pencil, Send, Trash2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";

import {
  BirthdayAvatar,
  BirthdayCard,
  birthdayDate,
  upcomingBirthdaysQuery,
  whenText,
  type UpcomingBirthday,
} from "@/components/admin/birthdays";
import {
  Badge,
  DataTable,
  Empty,
  Field,
  FormDialog,
  LoadError,
  Loading,
  ModuleOnly,
  PageHeader,
  SectionTitle,
  td,
  th,
} from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { isSuperAdmin } from "@/lib/account";
import { callFunction, describeError, unwrap } from "@/lib/admin";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/admin/birthdays")({
  component: () => (
    <ModuleOnly module="birthdays">
      <BirthdaysPage />
    </ModuleOnly>
  ),
});

function helsinkiYear() {
  return Number(
    new Intl.DateTimeFormat("en-GB", { year: "numeric", timeZone: "Europe/Helsinki" }).format(
      new Date(),
    ),
  );
}

function useBirthdayPage() {
  return useQuery({
    queryKey: ["birthdays-page"],
    queryFn: async () => {
      const [settings, wishes, missing] = await Promise.all([
        supabase
          .from("birthday_settings")
          .select("auto_send, remind_management")
          .eq("id", 1)
          .maybeSingle(),
        supabase
          .from("birthday_wishes")
          .select(
            "id, player_id, year, status, error, automatic, sent_at, created_at, players(first_name, last_name)",
          )
          .order("created_at", { ascending: false })
          .limit(30),
        supabase
          .from("players")
          .select("id, first_name, last_name")
          .eq("status", "approved")
          .eq("is_active", true)
          .is("date_of_birth", null)
          .order("first_name"),
      ]);
      return {
        autoSend: unwrap(settings)?.auto_send ?? false,
        remindManagement: unwrap(settings)?.remind_management ?? false,
        wishes: unwrap(wishes),
        missing: unwrap(missing),
      };
    },
  });
}

function BirthdaysPage() {
  const page = useBirthdayPage();
  const upcoming = useQuery(upcomingBirthdaysQuery(200));

  return (
    <div className="max-w-5xl">
      <PageHeader
        title="Birthdays"
        description="Birthdays come from each player's personal identity code (henkilötunnus). On their birthday, players get the Birthday wish email at 00:00 Helsinki time."
      />

      <div className="mt-8">
        <BirthdayCard linkToPage={false} />
      </div>

      {page.isPending ? (
        <Loading />
      ) : page.error ? (
        <LoadError error={page.error} />
      ) : (
        <>
          <SettingSwitch setting="auto_send" on={page.data.autoSend} />
          <SettingSwitch setting="remind_management" on={page.data.remindManagement} />
          {page.data.missing.length > 0 && (
            <p className="mt-4 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm">
              <strong>
                {page.data.missing.length} active{" "}
                {page.data.missing.length === 1 ? "player has" : "players have"} no birthday
              </strong>{" "}
              because their personal identity code is missing or not valid. Click a name to set it
              by hand:{" "}
              {page.data.missing.map((p, i) => (
                <span key={p.id}>
                  {i > 0 && ", "}
                  <EditBirthdayButton
                    playerId={p.id}
                    name={`${p.first_name} ${p.last_name}`}
                    date={null}
                    trigger={
                      <button type="button" className="underline underline-offset-2">
                        {p.first_name} {p.last_name}
                      </button>
                    }
                  />
                </span>
              ))}
              .
            </p>
          )}
        </>
      )}

      <SectionTitle>All birthdays, next first</SectionTitle>
      {upcoming.isPending ? (
        <Loading />
      ) : upcoming.error ? (
        <LoadError error={upcoming.error} />
      ) : upcoming.data.length === 0 ? (
        <Empty>No birthdays yet.</Empty>
      ) : (
        <BirthdayTable rows={upcoming.data} wishes={page.data?.wishes ?? []} />
      )}

      <SectionTitle>Sent wishes</SectionTitle>
      {page.data && <WishLog wishes={page.data.wishes} />}
    </div>
  );
}

type SettingKey = "auto_send" | "remind_management";

const settingTexts: Record<
  SettingKey,
  { title: string; on: string; off: string; turnedOn: string; turnedOff: string }
> = {
  auto_send: {
    title: "Automatic birthday email",
    on: "Sent at exactly 00:00 (Helsinki time) on each player's birthday, once a year. The text is the Birthday wish template under Notifications.",
    off: "Nobody gets a birthday email automatically. You can still send one by hand below.",
    turnedOn: "Automatic birthday emails are on",
    turnedOff: "Automatic birthday emails are off",
  },
  remind_management: {
    title: "Reminder to management the day before",
    on: "At 00:00 the day before a birthday, every management member gets an email (and a notification in the app) — except the birthday person. The text is the Birthday reminder template under Notifications.",
    off: "Management members don't get a reminder before birthdays.",
    turnedOn: "Management reminders are on",
    turnedOff: "Management reminders are off",
  },
};

function SettingSwitch({ setting, on }: { setting: SettingKey; on: boolean }) {
  const queryClient = useQueryClient();
  const [saving, setSaving] = useState(false);
  const text = settingTexts[setting];

  async function toggle() {
    setSaving(true);
    const { error } = await supabase
      .from("birthday_settings")
      .update(
        setting === "auto_send"
          ? { auto_send: !on, updated_at: new Date().toISOString() }
          : { remind_management: !on, updated_at: new Date().toISOString() },
      )
      .eq("id", 1);
    setSaving(false);
    if (error) return toast.error(describeError(error));
    await queryClient.invalidateQueries({ queryKey: ["birthdays-page"] });
    toast.success(on ? text.turnedOff : text.turnedOn);
  }

  const Icon = setting === "auto_send" ? Clock : BellRing;
  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-card p-5 shadow-sm">
      <div className="flex items-start gap-3">
        <span
          className={cn(
            "grid size-10 shrink-0 place-items-center rounded-full",
            on ? "bg-emerald-100 text-emerald-700" : "bg-muted text-muted-foreground",
          )}
        >
          <Icon className="size-5" aria-hidden />
        </span>
        <div>
          <p className="font-semibold text-navy">
            {text.title} {on ? "is on" : "is off"}
          </p>
          <p className="text-sm text-muted-foreground">{on ? text.on : text.off}</p>
        </div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={text.title}
        disabled={saving}
        onClick={toggle}
        className={cn(
          "relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-60",
          on ? "bg-emerald-600" : "bg-muted-foreground/30",
        )}
      >
        <span
          className={cn(
            "absolute top-1 left-1 size-5 rounded-full bg-white shadow transition-transform",
            on && "translate-x-5",
          )}
        />
      </button>
    </div>
  );
}

type Wish = NonNullable<ReturnType<typeof useBirthdayPage>["data"]>["wishes"][number];

function BirthdayTable({ rows, wishes }: { rows: UpcomingBirthday[]; wishes: Wish[] }) {
  const year = helsinkiYear();
  const thisYear = new Map(wishes.filter((w) => w.year === year).map((w) => [w.player_id, w]));

  return (
    <DataTable caption="Players' birthdays">
      <thead>
        <tr>
          <th scope="col" className={th}>
            Player
          </th>
          <th scope="col" className={th}>
            Birthday
          </th>
          <th scope="col" className={`${th} hidden sm:table-cell`}>
            Turns
          </th>
          <th scope="col" className={`${th} hidden md:table-cell`}>
            Wish {year}
          </th>
          <th scope="col" className={th}>
            <span className="sr-only">Send</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((b) => {
          const wish = thisYear.get(b.player_id);
          return (
            <tr key={b.player_id} className={cn(b.days_until === 0 && "bg-gold/10")}>
              <th scope="row" className={`${td} font-semibold`}>
                <Link
                  to="/admin/players/$playerId"
                  params={{ playerId: b.player_id }}
                  className="flex items-center gap-3 underline-offset-2 hover:underline"
                >
                  <BirthdayAvatar birthday={b} className="size-9 ring-0" />
                  <span>
                    {b.first_name} {b.last_name}
                  </span>
                </Link>
              </th>
              <td className={td}>
                <span className="block whitespace-nowrap">{birthdayDate(b.next_birthday)}</span>
                <span
                  className={cn(
                    "flex items-center gap-1 text-xs font-semibold",
                    b.days_until === 0 ? "text-amber-700" : "text-muted-foreground",
                  )}
                >
                  {b.days_until === 0 && <PartyPopper className="size-3.5" aria-hidden />}
                  {whenText(b.days_until)}
                </span>
              </td>
              <td className={`${td} hidden tabular-nums sm:table-cell`}>{b.turning}</td>
              <td className={`${td} hidden md:table-cell`}>
                <WishStatus wish={wish} />
              </td>
              <td className={`${td} text-right`}>
                <div className="flex justify-end gap-1">
                  <EditBirthdayButton
                    playerId={b.player_id}
                    name={`${b.first_name} ${b.last_name}`}
                    date={b.date_of_birth}
                  />
                  <SendWishButton birthday={b} alreadySent={wish?.status === "sent"} />
                </div>
              </td>
            </tr>
          );
        })}
      </tbody>
    </DataTable>
  );
}

function WishStatus({ wish }: { wish: Wish | undefined }) {
  if (!wish) return <span className="text-muted-foreground">—</span>;
  if (wish.status === "sent")
    return <Badge tone="good">{wish.automatic ? "Sent automatically" : "Sent by hand"}</Badge>;
  if (wish.status === "failed")
    return (
      <span title={wish.error ?? undefined}>
        <Badge tone="bad">Not sent</Badge>
      </span>
    );
  return <Badge>Sending…</Badge>;
}

function SendWishButton({
  birthday,
  alreadySent,
}: {
  birthday: UpcomingBirthday;
  alreadySent: boolean;
}) {
  const queryClient = useQueryClient();
  return (
    <FormDialog
      title={`Send a birthday wish to ${birthday.first_name}`}
      description={
        alreadySent
          ? `${birthday.first_name} already got this year's birthday email. Send it again now?`
          : `Sends the Birthday wish email to ${birthday.first_name} ${birthday.last_name} now.`
      }
      submitLabel="Send now"
      trigger={
        <Button size="sm" variant="secondary">
          <Send aria-hidden /> Send wish
          <span className="sr-only"> to {birthday.first_name}</span>
        </Button>
      }
      onSubmit={async () => {
        try {
          const result = await callFunction<{
            sent: number;
            skipped: string[];
            failed: { name: string; error: string }[];
          }>("send-email", { action: "birthday_send", playerIds: [birthday.player_id] });
          await queryClient.invalidateQueries({ queryKey: ["birthdays-page"] });
          if (result.failed.length > 0) return result.failed[0].error;
          if (result.sent === 0) return `${birthday.first_name} has no email address.`;
          toast.success(`Birthday wish sent to ${birthday.first_name}`);
          return null;
        } catch (e) {
          return e instanceof Error ? e.message : "The email wasn't sent.";
        }
      }}
    >
      <p className="flex items-center gap-2 rounded-md bg-gold/15 p-3 text-sm">
        <Cake className="size-4 text-amber-700" aria-hidden />
        {birthdayDate(birthday.next_birthday)}, turns {birthday.turning}
      </p>
    </FormDialog>
  );
}

function WishLog({ wishes }: { wishes: Wish[] }) {
  const { account } = useRouteContext({ from: "/admin" });
  const superAdmin = isSuperAdmin(account);
  const queryClient = useQueryClient();

  async function remove(w: Wish) {
    const name = w.players ? `${w.players.first_name} ${w.players.last_name}` : "this player";
    if (
      !window.confirm(
        `Delete the ${w.year} wish record for ${name}? If it's still their birthday today, the automatic email could be sent again.`,
      )
    )
      return;
    const { error } = await supabase.from("birthday_wishes").delete().eq("id", w.id);
    if (error) return toast.error(describeError(error));
    await queryClient.invalidateQueries({ queryKey: ["birthdays-page"] });
    toast.success("Record deleted");
  }

  if (wishes.length === 0)
    return <Empty>No birthday emails sent yet. The first goes out at the next birthday.</Empty>;
  return (
    <DataTable caption="Birthday emails sent">
      <thead>
        <tr>
          <th scope="col" className={th}>
            Player
          </th>
          <th scope="col" className={th}>
            When
          </th>
          <th scope="col" className={th}>
            Status
          </th>
          {superAdmin && (
            <th scope="col" className={th}>
              <span className="sr-only">Delete</span>
            </th>
          )}
        </tr>
      </thead>
      <tbody>
        {wishes.map((w) => (
          <tr key={w.id}>
            <td className={`${td} font-semibold`}>
              {w.players ? `${w.players.first_name} ${w.players.last_name}` : "—"}
            </td>
            <td className={`${td} whitespace-nowrap`}>
              {new Intl.DateTimeFormat("en-GB", {
                day: "numeric",
                month: "short",
                year: "numeric",
                hour: "2-digit",
                minute: "2-digit",
                timeZone: "Europe/Helsinki",
              }).format(new Date(w.sent_at ?? w.created_at))}
            </td>
            <td className={td}>
              <WishStatus wish={w} />
              {w.status === "failed" && w.error && (
                <span className="mt-1 block text-xs text-muted-foreground">{w.error}</span>
              )}
            </td>
            {superAdmin && (
              <td className={`${td} text-right`}>
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-destructive"
                  onClick={() => remove(w)}
                  aria-label="Delete this record"
                >
                  <Trash2 aria-hidden />
                </Button>
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </DataTable>
  );
}

/** Sets a player's birthday by hand, or goes back to the personal code. */
function EditBirthdayButton({
  playerId,
  name,
  date,
  trigger,
}: {
  playerId: string;
  name: string;
  date: string | null;
  trigger?: ReactNode;
}) {
  const queryClient = useQueryClient();
  const [fromCode, setFromCode] = useState(false);
  return (
    <FormDialog
      title={`Birthday of ${name}`}
      description="Birthdays normally come from the personal identity code. A date set here replaces it."
      submitLabel="Save"
      trigger={
        trigger ?? (
          <Button size="sm" variant="ghost">
            <Pencil aria-hidden /> Edit
            <span className="sr-only"> birthday of {name}</span>
          </Button>
        )
      }
      onSubmit={async (form) => {
        const value = String(form.get("date") ?? "");
        if (!fromCode && !value) return "Pick the date.";
        const { error } = await supabase.rpc("set_player_birthday", {
          p_player_id: playerId,
          p_date: (fromCode ? null : value) as string,
        });
        if (error) return describeError(error);
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ["upcoming-birthdays"] }),
          queryClient.invalidateQueries({ queryKey: ["birthdays-page"] }),
        ]);
        toast.success("Birthday saved");
        return null;
      }}
    >
      <Field
        label="Birthday"
        name="date"
        type="date"
        disabled={fromCode}
        defaultValue={date ?? ""}
        max={new Date().toISOString().slice(0, 10)}
      />
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          className="size-4"
          checked={fromCode}
          onChange={(e) => setFromCode(e.target.checked)}
        />
        Take it from the personal identity code instead
      </label>
    </FormDialog>
  );
}
