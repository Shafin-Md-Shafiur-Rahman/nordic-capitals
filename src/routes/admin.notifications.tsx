import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Info } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import {
  Field,
  FormError,
  LoadError,
  Loading,
  ModuleOnly,
  PageHeader,
  SectionTitle,
  TextAreaField,
} from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { describeError, formatIban, formatMoney, unwrap } from "@/lib/admin";

export const Route = createFileRoute("/admin/notifications")({
  component: () => (
    <ModuleOnly module="notifications">
      <NotificationsPage />
    </ModuleOnly>
  ),
});

const placeholders = [
  ["first_name", "Player's first name"],
  ["last_name", "Player's last name"],
  ["amount_due", "What the player owes"],
  ["reference_number", "Player's bank reference"],
  ["account_name", "Club account name"],
  ["iban", "Club IBAN"],
  ["bic", "Club BIC"],
] as const;

function useNotificationData() {
  return useQuery({
    queryKey: ["notifications"],
    queryFn: async () => {
      const [settings, templates] = await Promise.all([
        supabase.from("club_settings").select("*").eq("id", 1).single(),
        supabase.from("message_templates").select("*").eq("purpose", "payment_reminder"),
      ]);
      return { settings: unwrap(settings), templates: unwrap(templates) };
    },
  });
}

function fillTemplate(text: string, settings: Tables<"club_settings">) {
  const sample: Record<string, string> = {
    first_name: "Aino",
    last_name: "Virtanen",
    amount_due: formatMoney(40),
    reference_number: "100 00003",
    account_name: settings.account_name ?? "(account name)",
    iban: settings.iban ? formatIban(settings.iban) : "(IBAN)",
    bic: settings.bic ?? "(BIC)",
  };
  return text.replace(/\{\{\s*(\w+)\s*\}\}/g, (match, key: string) => sample[key] ?? match);
}

function NotificationsPage() {
  const { data, isPending, error } = useNotificationData();

  return (
    <div className="max-w-4xl">
      <PageHeader
        title="Notifications"
        description="Payment reminders to players by email and WhatsApp."
      />
      <p className="mt-6 flex gap-2 rounded-md border border-border bg-card p-3 text-sm">
        <Info className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
        <span>
          Messages aren't sent yet. Sending needs an email provider (e.g. Resend) and a WhatsApp
          provider (e.g. Twilio or WhatsApp Business). You can set up the switches and templates
          now.
        </span>
      </p>
      {isPending ? (
        <Loading />
      ) : error ? (
        <LoadError error={error} />
      ) : (
        <>
          <SettingsForm settings={data.settings} />
          {(["email", "whatsapp"] as const).map((channel) => {
            const template = data.templates.find((t) => t.channel === channel);
            return template ? (
              <TemplateForm key={template.id} template={template} settings={data.settings} />
            ) : null;
          })}
        </>
      )}
    </div>
  );
}

function SettingsForm({ settings }: { settings: Tables<"club_settings"> }) {
  const queryClient = useQueryClient();
  const [email, setEmail] = useState(settings.email_notifications_enabled);
  const [whatsapp, setWhatsapp] = useState(settings.whatsapp_notifications_enabled);
  const [day, setDay] = useState(String(settings.reminder_day));
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const reminderDay = Number(day);
    if (!Number.isInteger(reminderDay) || reminderDay < 1 || reminderDay > 28)
      return setError("Reminder day must be between 1 and 28.");
    setError(null);
    setPending(true);
    const { error } = await supabase
      .from("club_settings")
      .update({
        email_notifications_enabled: email,
        whatsapp_notifications_enabled: whatsapp,
        reminder_day: reminderDay,
      })
      .eq("id", 1);
    setPending(false);
    if (error) return setError(describeError(error));
    await queryClient.invalidateQueries();
    toast.success("Notification settings saved");
  }

  return (
    <section>
      <SectionTitle>Settings</SectionTitle>
      <form className="max-w-md space-y-5" onSubmit={handleSubmit}>
        <div className="flex items-center justify-between gap-4">
          <Label htmlFor="email-enabled">Email notifications</Label>
          <Switch id="email-enabled" checked={email} onCheckedChange={setEmail} />
        </div>
        <div className="flex items-center justify-between gap-4">
          <Label htmlFor="whatsapp-enabled">WhatsApp notifications</Label>
          <Switch id="whatsapp-enabled" checked={whatsapp} onCheckedChange={setWhatsapp} />
        </div>
        <Field
          label="Reminder day of the month"
          name="reminder_day"
          type="number"
          min={1}
          max={28}
          value={day}
          onChange={(e) => setDay(e.target.value)}
          help="Players who owe money get a reminder on this day, once sending is set up."
          className="max-w-48"
        />
        <FormError message={error} />
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save settings"}
        </Button>
      </form>
    </section>
  );
}

function TemplateForm({
  template,
  settings,
}: {
  template: Tables<"message_templates">;
  settings: Tables<"club_settings">;
}) {
  const queryClient = useQueryClient();
  const isEmail = template.channel === "email";
  const [subject, setSubject] = useState(template.subject ?? "");
  const [body, setBody] = useState(template.body);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const idPrefix = `tpl-${template.channel}`;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!body.trim()) return setError("The message can't be empty.");
    if (isEmail && !subject.trim()) return setError("Add a subject.");
    setError(null);
    setPending(true);
    const { error } = await supabase
      .from("message_templates")
      .update(isEmail ? { subject: subject.trim(), body } : { body })
      .eq("id", template.id);
    setPending(false);
    if (error) return setError(describeError(error));
    await queryClient.invalidateQueries();
    toast.success(`${isEmail ? "Email" : "WhatsApp"} template saved`);
  }

  return (
    <section>
      <SectionTitle>{isEmail ? "Email template" : "WhatsApp template"}</SectionTitle>
      <div className="grid gap-6 lg:grid-cols-2">
        <form className="space-y-4" onSubmit={handleSubmit}>
          {isEmail && (
            <Field
              id={`${idPrefix}-subject`}
              label="Subject"
              name="subject"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              maxLength={200}
            />
          )}
          <TextAreaField
            id={`${idPrefix}-body`}
            label="Message"
            name="body"
            rows={isEmail ? 11 : 5}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            maxLength={5000}
          />
          <details className="text-sm">
            <summary className="cursor-pointer text-muted-foreground">
              Placeholders you can use
            </summary>
            <ul className="mt-2 space-y-1">
              {placeholders.map(([key, label]) => (
                <li key={key}>
                  <code className="rounded bg-secondary px-1">{`{{${key}}}`}</code> {label}
                </li>
              ))}
            </ul>
          </details>
          <FormError message={error} />
          <Button type="submit" disabled={pending}>
            {pending ? "Saving…" : "Save template"}
          </Button>
        </form>
        <div>
          <p className="mb-1.5 text-sm font-medium">Preview with sample player</p>
          <div className="rounded-xl border border-border bg-card shadow-card p-4 text-sm whitespace-pre-wrap">
            {isEmail && <p className="mb-3 font-semibold">{fillTemplate(subject, settings)}</p>}
            {fillTemplate(body, settings)}
          </div>
        </div>
      </div>
    </section>
  );
}
