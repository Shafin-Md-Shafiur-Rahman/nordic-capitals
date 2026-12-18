import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useRouteContext } from "@tanstack/react-router";
import { Plus, Send, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import {
  Empty,
  Field,
  FormDialog,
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { isSuperAdmin } from "@/lib/account";
import { callFunction, describeError, formatIban, formatMoney, unwrap } from "@/lib/admin";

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
  ["sign_in_link", "Sign-in link (only in the Sign-in link email)"],
  ["task_title", "Task title (only in the Task emails)"],
  ["task_description", "Task description (Task emails)"],
  ["task_due_date", "Task due date (Task emails)"],
  ["task_type", "Individual task or Group task (Task emails)"],
  ["task_members", "Other group members (Task emails)"],
  ["portal_link", "Link to the player page (Task emails)"],
  ["rework_note", "The board's feedback (Task needs rework email)"],
  ["player_name", "Birthday person's full name (Birthday reminder email)"],
  ["birthday_date", "The birthday, e.g. Tuesday 15 December (Birthday reminder email)"],
  ["turning", "Age they turn (Birthday reminder email)"],
] as const;

function useNotificationData() {
  return useQuery({
    queryKey: ["notifications"],
    queryFn: async () => {
      const [settings, templates, email] = await Promise.all([
        supabase.from("club_settings").select("*").eq("id", 1).single(),
        supabase.from("message_templates").select("*").order("name"),
        // Only super admins can read this row; others get null.
        supabase.from("email_settings").select("*").eq("id", 1).maybeSingle(),
      ]);
      return {
        settings: unwrap(settings),
        templates: unwrap(templates),
        email: email.data ?? null,
      };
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
    sign_in_link: "https://nordiccapitals.fi/example-sign-in-link",
  };
  return text.replace(/\{\{\s*(\w+)\s*\}\}/g, (match, key: string) => sample[key] ?? match);
}

function NotificationsPage() {
  const { data, isPending, error } = useNotificationData();

  return (
    <div className="max-w-5xl">
      <PageHeader
        title="Notifications"
        description="Payment reminders, email templates and how club email is sent."
      />
      {isPending ? (
        <Loading />
      ) : error ? (
        <LoadError error={error} />
      ) : (
        <Tabs defaultValue="reminders" className="mt-6">
          <TabsList>
            <TabsTrigger value="reminders">Reminders</TabsTrigger>
            <TabsTrigger value="templates">Email templates</TabsTrigger>
            <TabsTrigger value="sending">Email sending</TabsTrigger>
          </TabsList>
          <TabsContent value="reminders">
            <SettingsForm settings={data.settings} />
            {data.templates
              .filter((t) => t.channel === "whatsapp" && t.purpose === "payment_reminder")
              .map((template) => (
                <TemplateForm key={template.id} template={template} settings={data.settings} />
              ))}
          </TabsContent>
          <TabsContent value="templates">
            <EmailTemplates
              templates={data.templates.filter((t) => t.channel === "email")}
              settings={data.settings}
            />
          </TabsContent>
          <TabsContent value="sending">
            <EmailSending email={data.email} />
          </TabsContent>
        </Tabs>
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
          help="The day of the month payment reminders are due to go out."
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

// Templates the site relies on; they can be edited but not deleted.
const builtInPurposes = new Set([
  "payment_reminder",
  "registration_received",
  "registration_approved",
  "sign_in_link",
  "password_reset",
  "birthday",
  "work_task_assigned",
  "work_task_rework",
  "work_task_reminder",
  "birthday_reminder",
]);

const starterHtml = `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#0d1b33;max-width:560px">
  <p>Hi {{first_name}},</p>
  <p>Write your message here.</p>
  <p>Nordic Capitals</p>
</div>`;

function EmailTemplates({
  templates,
  settings,
}: {
  templates: Tables<"message_templates">[];
  settings: Tables<"club_settings">;
}) {
  const [selectedId, setSelectedId] = useState(templates[0]?.id ?? null);
  const selected = templates.find((t) => t.id === selectedId) ?? templates[0];

  return (
    <section>
      <SectionTitle actions={<NewTemplateButton onCreated={setSelectedId} />}>
        Email templates
      </SectionTitle>
      <p className="-mt-2 mb-5 max-w-2xl text-sm text-muted-foreground">
        Each email is written in HTML. Placeholders like{" "}
        <code className="rounded bg-secondary px-1">{"{{first_name}}"}</code> are filled in for
        every player. Send a template to players from the Players page.
      </p>
      {templates.length === 0 ? (
        <Empty>No email templates yet.</Empty>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[14rem_1fr]">
          <nav aria-label="Email templates">
            <ul className="space-y-1">
              {templates.map((t) => (
                <li key={t.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(t.id)}
                    aria-current={t.id === selected?.id ? "true" : undefined}
                    className={`w-full rounded-md px-3 py-2 text-left text-sm ${t.id === selected?.id ? "bg-secondary font-semibold text-navy" : "text-muted-foreground hover:bg-muted"}`}
                  >
                    {t.name ?? t.purpose}
                  </button>
                </li>
              ))}
            </ul>
          </nav>
          {selected && (
            <HtmlTemplateForm key={selected.id} template={selected} settings={settings} />
          )}
        </div>
      )}
    </section>
  );
}

function NewTemplateButton({ onCreated }: { onCreated: (id: string) => void }) {
  const queryClient = useQueryClient();
  return (
    <FormDialog
      title="New email template"
      submitLabel="Create template"
      trigger={
        <Button size="sm" variant="secondary">
          <Plus aria-hidden /> New template
        </Button>
      }
      onSubmit={async (form) => {
        const name = String(form.get("name") ?? "").trim();
        const subject = String(form.get("subject") ?? "").trim();
        if (!name || !subject) return "Enter a name and a subject.";
        const purpose = name
          .toLowerCase()
          .replace(/[^a-z]+/g, "_")
          .replace(/^_|_$/g, "")
          .slice(0, 50);
        if (!purpose) return "Use letters in the name.";
        const { data, error } = await supabase
          .from("message_templates")
          .insert({
            channel: "email",
            purpose,
            name,
            subject,
            body: "Hi {{first_name}},\n\nWrite your message here.\n\nNordic Capitals",
            body_html: starterHtml,
          })
          .select("id")
          .single();
        if (error)
          return error.code === "23505"
            ? "A template with a similar name already exists."
            : describeError(error);
        await queryClient.invalidateQueries();
        onCreated(data.id);
        toast.success("Template created");
        return null;
      }}
    >
      <Field label="Name" name="name" required maxLength={100} placeholder="e.g. Training update" />
      <Field label="Subject" name="subject" required maxLength={200} />
    </FormDialog>
  );
}

function HtmlTemplateForm({
  template,
  settings,
}: {
  template: Tables<"message_templates">;
  settings: Tables<"club_settings">;
}) {
  const queryClient = useQueryClient();
  const [name, setName] = useState(template.name ?? "");
  const [subject, setSubject] = useState(template.subject ?? "");
  const [html, setHtml] = useState(template.body_html ?? "");
  const [text, setText] = useState(template.body);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const builtIn = builtInPurposes.has(template.purpose);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim() || !subject.trim()) return setError("Add a name and a subject.");
    if (!html.trim()) return setError("The HTML email can't be empty.");
    if (!text.trim())
      return setError("Add a plain-text version for email apps that don't show HTML.");
    setError(null);
    setPending(true);
    const { error } = await supabase
      .from("message_templates")
      .update({ name: name.trim(), subject: subject.trim(), body_html: html, body: text })
      .eq("id", template.id);
    setPending(false);
    if (error) return setError(describeError(error));
    await queryClient.invalidateQueries();
    toast.success("Template saved");
  }

  async function remove() {
    if (!window.confirm(`Delete the “${template.name ?? template.purpose}” template?`)) return;
    const { error } = await supabase.from("message_templates").delete().eq("id", template.id);
    if (error) return toast.error(describeError(error));
    await queryClient.invalidateQueries();
    toast.success("Template deleted");
  }

  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <form className="space-y-4" onSubmit={handleSubmit}>
        <Field
          id={`tpl-${template.id}-name`}
          label="Name"
          name="name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={100}
        />
        <Field
          id={`tpl-${template.id}-subject`}
          label="Subject"
          name="subject"
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          maxLength={200}
        />
        <div className="space-y-1.5">
          <Label htmlFor={`tpl-${template.id}-html`} className="text-sm font-semibold">
            HTML email
          </Label>
          <textarea
            id={`tpl-${template.id}-html`}
            name="body_html"
            rows={16}
            spellCheck={false}
            value={html}
            onChange={(e) => setHtml(e.target.value)}
            maxLength={100000}
            className="field-control py-2 font-mono text-xs leading-relaxed"
          />
        </div>
        <TextAreaField
          id={`tpl-${template.id}-text`}
          label="Plain-text version"
          name="body"
          rows={5}
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={5000}
        />
        <p className="-mt-2 text-xs text-muted-foreground">
          Shown by email apps that don't display HTML.
        </p>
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
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={pending}>
            {pending ? "Saving…" : "Save template"}
          </Button>
          {!builtIn && (
            <Button type="button" variant="ghost" className="text-destructive" onClick={remove}>
              <Trash2 aria-hidden /> Delete
            </Button>
          )}
        </div>
      </form>
      <div>
        <p className="mb-1.5 text-sm font-medium">Preview with a sample player</p>
        <div className="overflow-hidden rounded-md border border-border bg-white">
          <p className="border-b border-border px-4 py-2.5 text-sm">
            <span className="text-muted-foreground">Subject: </span>
            <span className="font-semibold">{fillTemplate(subject, settings)}</span>
          </p>
          {/* Sandboxed: the HTML can't run scripts or reach this page. */}
          <iframe
            title="Email preview"
            sandbox=""
            srcDoc={fillTemplate(html, settings)}
            className="h-[30rem] w-full bg-white"
          />
        </div>
      </div>
    </div>
  );
}

function EmailSending({ email }: { email: Tables<"email_settings"> | null }) {
  const { account } = useRouteContext({ from: "/admin" });
  if (!email || !isSuperAdmin(account)) {
    return (
      <section>
        <SectionTitle>Email sending</SectionTitle>
        <p className="text-muted-foreground">Only super admins can set up email sending.</p>
      </section>
    );
  }
  return <EmailSendingForm email={email} defaultTestTo={account.email} />;
}

function EmailSendingForm({
  email,
  defaultTestTo,
}: {
  email: Tables<"email_settings">;
  defaultTestTo: string;
}) {
  const queryClient = useQueryClient();
  const [provider, setProvider] = useState<"gmail" | "resend">(email.provider ?? "gmail");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [testTo, setTestTo] = useState(defaultTestTo);
  const [testing, setTesting] = useState(false);
  const secretSet = provider === "gmail" ? email.gmail_password_set : email.resend_api_key_set;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const value = (name: string) => {
      const v = String(form.get(name) ?? "").trim();
      return v === "" ? null : v;
    };
    const secret = value("secret");
    if (provider === "gmail" && !value("gmail_user")) return setError("Enter the Gmail address.");
    if (provider === "resend" && !value("from_email"))
      return setError("Enter the From address. It must be on a domain verified in Resend.");
    if (!secret && !secretSet)
      return setError(
        provider === "gmail" ? "Enter the Gmail app password." : "Enter the Resend API key.",
      );
    setError(null);
    setPending(true);
    const { error: saveError } = await supabase
      .from("email_settings")
      .update({
        provider,
        from_name: value("from_name"),
        from_email: value("from_email"),
        reply_to: value("reply_to"),
        ...(provider === "gmail" ? { gmail_user: value("gmail_user") } : {}),
      })
      .eq("id", 1);
    if (!saveError && secret) {
      const { error: secretError } = await supabase.rpc("set_email_secret", {
        p_provider: provider,
        p_secret: secret,
      });
      if (secretError) {
        setPending(false);
        return setError(describeError(secretError));
      }
    }
    setPending(false);
    if (saveError)
      return setError(
        saveError.code === "23514" ? "Check the email addresses." : describeError(saveError),
      );
    const secretInput = formElement.elements.namedItem("secret");
    if (secretInput instanceof HTMLInputElement) secretInput.value = "";
    await queryClient.invalidateQueries();
    toast.success("Email sending saved");
  }

  async function forgetSecret() {
    if (
      !window.confirm(
        "Remove the saved password or key? Email stops sending until you add it again.",
      )
    )
      return;
    const { error } = await supabase.rpc("set_email_secret", {
      p_provider: provider,
      p_secret: null as unknown as string,
    });
    if (error) return toast.error(describeError(error));
    await queryClient.invalidateQueries();
    toast.success("Removed");
  }

  async function sendTest() {
    setTesting(true);
    try {
      await callFunction("send-email", { action: "test", to: testTo });
      toast.success(`Test email sent to ${testTo}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "The test email wasn't sent.");
    } finally {
      setTesting(false);
    }
  }

  const options = [
    {
      value: "gmail" as const,
      title: "Gmail",
      text: "Sends from a Gmail or Google Workspace account over SMTP. Needs an app password.",
    },
    {
      value: "resend" as const,
      title: "Resend",
      text: "Sends through resend.com from your own domain. Needs an API key and a verified domain.",
    },
  ];

  return (
    <section>
      <SectionTitle>Email sending</SectionTitle>
      <form className="max-w-2xl space-y-6" onSubmit={handleSubmit}>
        <fieldset>
          <legend className="mb-2 text-sm font-semibold">Send club email with</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            {options.map((o) => (
              <label
                key={o.value}
                className={`cursor-pointer rounded-md border p-4 ${provider === o.value ? "border-navy ring-1 ring-navy" : "border-border"}`}
              >
                <span className="flex items-center gap-2 font-semibold">
                  <input
                    type="radio"
                    name="provider"
                    value={o.value}
                    checked={provider === o.value}
                    onChange={() => setProvider(o.value)}
                    className="size-4"
                  />
                  {o.title}
                  {email.provider === o.value && (
                    <span className="text-xs font-normal text-muted-foreground">(in use)</span>
                  )}
                </span>
                <span className="mt-1 block text-sm text-muted-foreground">{o.text}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="From name"
            name="from_name"
            defaultValue={email.from_name ?? "Nordic Capitals"}
            maxLength={100}
          />
          <Field
            label={provider === "gmail" ? "From address (optional)" : "From address"}
            name="from_email"
            type="email"
            defaultValue={email.from_email ?? ""}
            help={
              provider === "gmail"
                ? "Leave empty to send from the Gmail address. Another address must be set up as an alias in Gmail."
                : "Must be on a domain you verified in Resend, e.g. club@nordiccapitals.fi."
            }
          />
          <Field
            label="Reply-to address (optional)"
            name="reply_to"
            type="email"
            defaultValue={email.reply_to ?? ""}
          />
          {provider === "gmail" && (
            <Field
              label="Gmail address"
              name="gmail_user"
              type="email"
              defaultValue={email.gmail_user ?? ""}
              help="The account that signs in to Gmail's SMTP server."
            />
          )}
        </div>

        <div className="space-y-2">
          <Field
            key={provider}
            label={provider === "gmail" ? "Gmail app password" : "Resend API key"}
            name="secret"
            type="password"
            autoComplete="off"
            placeholder={secretSet ? "Saved. Type a new one to replace it." : ""}
            help={
              provider === "gmail"
                ? "Create one at myaccount.google.com/apppasswords (2-step verification must be on). Your normal Gmail password won't work."
                : "Create one at resend.com/api-keys with sending access."
            }
          />
          {secretSet && (
            <button
              type="button"
              onClick={forgetSecret}
              className="text-sm text-destructive underline underline-offset-4"
            >
              Remove the saved {provider === "gmail" ? "password" : "key"}
            </button>
          )}
          <p className="text-xs text-muted-foreground">
            It's stored in the database where nobody can read it back, not even super admins. Only
            the server uses it to send email.
          </p>
        </div>

        <FormError message={error} />
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save email sending"}
        </Button>
      </form>

      <div className="mt-10 max-w-2xl rounded-md border border-border p-4">
        <h3 className="text-xl">Send a test email</h3>
        <p className="mt-1 text-sm text-muted-foreground">Save first, then check it arrives.</p>
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <Field
            label="Send to"
            name="test_to"
            type="email"
            value={testTo}
            onChange={(e) => setTestTo(e.target.value)}
            className="min-w-64 flex-1"
          />
          <Button
            type="button"
            variant="secondary"
            onClick={sendTest}
            disabled={testing || !email.provider}
          >
            <Send aria-hidden /> {testing ? "Sending…" : "Send test"}
          </Button>
        </div>
      </div>
    </section>
  );
}
