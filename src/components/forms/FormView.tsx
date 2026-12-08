import { CheckCircle2, FileUp, Paperclip, Plus, X } from "lucide-react";
import { useState, type FormEvent } from "react";

import { InlineText, StoryText } from "@/components/site/StoryText";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import {
  acceptAttribute,
  acceptLabels,
  checkUpload,
  formatFileSize,
  formFields,
  uploadFormFile,
  type ClubForm,
  type FileValue,
  type FormField,
  squadMax,
  squadRoleAt,
  type SquadRow,
} from "@/lib/forms";
import { siteMediaUrl } from "@/lib/site-content";
import { cn } from "@/lib/utils";

type FormContent = Pick<
  ClubForm,
  "id" | "title" | "subtitle" | "intro" | "banner_path" | "fields" | "success_message"
>;

/**
 * A registration form as people see it. In preview mode (the form builder)
 * nothing is sent; `bannerUrl` shows a picture that isn't saved yet.
 */
export function FormView({
  form,
  preview = false,
  bannerUrl,
}: {
  form: FormContent;
  preview?: boolean;
  bannerUrl?: string | null;
}) {
  const fields = formFields(form);
  const banner = bannerUrl !== undefined ? bannerUrl : siteMediaUrl(form.banner_path);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<"idle" | "sending" | "sent">("idle");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (preview) return;
    const data = new FormData(event.currentTarget);
    setError(null);

    for (const field of fields) {
      if (field.type !== "squad") continue;
      const rows = readSquad(data, field.id);
      if (field.required && !rows.length)
        return setError(`Add at least one player to “${field.label}”.`);
      const problem = squadProblem(data, field, rows);
      if (problem) return setError(`${field.label}: ${problem}`);
    }

    // Check every file first, so nothing is uploaded for a form that can't be sent.
    for (const field of fields) {
      if (field.type !== "file") continue;
      const file = data.get(field.id);
      if (file instanceof File && file.size > 0) {
        const problem = checkUpload(file, field.accept);
        if (problem) return setError(`${field.label}: ${problem}`);
      } else if (field.required) {
        return setError(`Add a file for “${field.label}”.`);
      }
    }

    setStatus("sending");
    try {
      const answers: Record<string, string | boolean | FileValue | SquadRow[] | null> = {};
      for (const field of fields) {
        if (field.type === "heading") continue;
        if (field.type === "squad") answers[field.id] = readSquad(data, field.id);
        else if (field.type === "checkbox") answers[field.id] = data.get(field.id) === "on";
        else if (field.type === "file") {
          const file = data.get(field.id);
          answers[field.id] =
            file instanceof File && file.size > 0 ? await uploadFormFile(form.id, file) : null;
        } else answers[field.id] = String(data.get(field.id) ?? "").trim() || null;
      }
      const { error: submitError } = await supabase.rpc("submit_form", {
        p_form_id: form.id,
        p_answers: answers,
      });
      if (submitError) throw new Error(submitError.message);
      setStatus("sent");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      setStatus("idle");
      setError(e instanceof Error ? e.message : "The form couldn't be sent. Try again.");
    }
  }

  return (
    <article className="overflow-hidden rounded-2xl border border-border bg-card shadow-card">
      <header className="relative">
        {banner ? (
          <img src={banner} alt="" className="aspect-[3/1] w-full object-cover" />
        ) : (
          <div className="h-3 bg-gradient-to-r from-navy via-primary to-gold" />
        )}
        <div className="border-b border-border px-6 py-7 sm:px-10">
          <h1 className="text-3xl leading-tight text-navy sm:text-4xl">
            {form.title || "Untitled form"}
          </h1>
          {form.subtitle && (
            <p className="mt-2 text-lg leading-relaxed text-muted-foreground">
              <InlineText text={form.subtitle} />
            </p>
          )}
        </div>
      </header>

      {status === "sent" ? (
        <div className="flex flex-col items-center px-6 py-14 text-center sm:px-10">
          <CheckCircle2 className="size-14 text-emerald-600" aria-hidden />
          <h2 className="mt-4 text-2xl text-navy">Thank you!</h2>
          <p className="mt-2 max-w-md text-muted-foreground">
            {form.success_message ? (
              <InlineText text={form.success_message} />
            ) : (
              "Your form has been sent to Nordic Capitals."
            )}
          </p>
        </div>
      ) : (
        <form className="space-y-6 px-6 py-8 sm:px-10" onSubmit={handleSubmit}>
          {form.intro && (
            <div className="text-[15px] leading-7 text-foreground/90">
              <StoryText text={form.intro} />
            </div>
          )}
          {fields.length === 0 && (
            <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
              No questions yet.
            </p>
          )}
          {fields.map((field) => (
            <FieldInput key={field.id} field={field} preview={preview} />
          ))}

          {error && (
            <p
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-800"
            >
              {error}
            </p>
          )}
          {fields.some((f) => f.required) && (
            <p className="text-xs text-muted-foreground">
              <span className="text-red-600">*</span> Required
            </p>
          )}
          <Button
            type="submit"
            disabled={preview || status === "sending"}
            className="h-11 w-full font-semibold sm:w-auto sm:px-10"
          >
            {status === "sending" ? "Sending…" : "Send"}
          </Button>
          {preview && (
            <p className="text-xs text-muted-foreground">Preview: the Send button is off here.</p>
          )}
        </form>
      )}
    </article>
  );
}

function FieldLabel({ field, htmlFor }: { field: FormField; htmlFor: string }) {
  return (
    <Label htmlFor={htmlFor} className="text-sm font-semibold">
      {field.label || "Untitled question"}
      {field.required && (
        <span className="ml-0.5 text-red-600" aria-hidden>
          *
        </span>
      )}
    </Label>
  );
}

function Help({ id, text }: { id: string; text?: string }) {
  if (!text) return null;
  return (
    <p id={id} className="text-xs text-muted-foreground">
      {text}
    </p>
  );
}

function FieldInput({ field, preview }: { field: FormField; preview: boolean }) {
  const id = `q-${field.id}`;
  const helpId = field.help ? `${id}-help` : undefined;

  if (field.type === "heading")
    return (
      <div className="border-b border-border pb-2 pt-4">
        <h2 className="text-xl text-navy">{field.label || "Section"}</h2>
        {field.help && <p className="mt-1 text-sm text-muted-foreground">{field.help}</p>}
      </div>
    );

  if (field.type === "checkbox")
    return (
      <div className="space-y-1">
        <label htmlFor={id} className="flex items-start gap-3 text-sm font-medium">
          <input
            id={id}
            name={field.id}
            type="checkbox"
            required={field.required}
            aria-describedby={helpId}
            className="mt-0.5 size-4 shrink-0 accent-primary"
          />
          <span>
            {field.label || "Untitled question"}
            {field.required && <span className="ml-0.5 text-red-600">*</span>}
          </span>
        </label>
        <div className="pl-7">
          <Help id={`${id}-help`} text={field.help} />
        </div>
      </div>
    );

  if (field.type === "file") return <FileInput field={field} preview={preview} />;
  if (field.type === "squad") return <SquadInput field={field} />;

  const common = {
    id,
    name: field.id,
    required: field.required,
    "aria-describedby": helpId,
  };

  return (
    <div className="space-y-1.5">
      <FieldLabel field={field} htmlFor={id} />
      {field.type === "textarea" ? (
        <textarea {...common} rows={4} maxLength={5000} className="field-control min-h-28 py-2.5" />
      ) : field.type === "select" ? (
        <select {...common} defaultValue="" className="field-control h-11">
          <option value="" disabled>
            Choose…
          </option>
          {(field.options ?? []).map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
      ) : (
        <Input
          {...common}
          className="h-11"
          maxLength={500}
          {...(field.type === "date"
            ? { type: "date" }
            : field.type === "email"
              ? { type: "email", autoComplete: "email" }
              : field.type === "phone"
                ? { type: "tel", autoComplete: "tel" }
                : field.type === "number"
                  ? { inputMode: "decimal", pattern: "-?[0-9]+([.,][0-9]+)?" }
                  : { type: "text" })}
        />
      )}
      <Help id={`${id}-help`} text={field.help} />
    </div>
  );
}

function FileInput({ field, preview }: { field: FormField; preview: boolean }) {
  const id = `q-${field.id}`;
  const [file, setFile] = useState<File | null>(null);
  const accept = field.accept ?? "both";

  return (
    <div className="space-y-1.5">
      <FieldLabel field={field} htmlFor={id} />
      <label
        htmlFor={id}
        className={cn(
          "flex cursor-pointer items-center gap-4 rounded-xl border-2 border-dashed border-border bg-secondary/40 p-4 transition hover:border-primary/60 hover:bg-secondary",
          file && "border-solid border-primary/40 bg-primary/5",
        )}
      >
        <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-card text-primary shadow-sm">
          {file ? (
            <Paperclip className="size-5" aria-hidden />
          ) : (
            <FileUp className="size-5" aria-hidden />
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-navy">
            {file ? file.name : "Choose a file"}
          </span>
          <span className="block text-xs text-muted-foreground">
            {file ? formatFileSize(file.size) : `${acceptLabels[accept]} · max 10 MB`}
          </span>
        </span>
        {file && (
          <button
            type="button"
            aria-label="Remove file"
            className="rounded-md p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground"
            onClick={(e) => {
              e.preventDefault();
              const input = document.getElementById(id) as HTMLInputElement | null;
              if (input) input.value = "";
              setFile(null);
            }}
          >
            <X className="size-4" />
          </button>
        )}
      </label>
      <input
        id={id}
        name={field.id}
        type="file"
        accept={acceptAttribute(accept)}
        disabled={preview}
        className="sr-only"
        aria-describedby={field.help ? `${id}-help` : undefined}
        onChange={(e) => setFile(e.target.files?.[0] ?? null)}
      />
      <Help id={`${id}-help`} text={field.help} />
    </div>
  );
}

/** Squad rows from the form, in order; rows without a name are left out. */
function readSquad(data: FormData, id: string): SquadRow[] {
  const names = data.getAll(`${id}__name`);
  const keepers = data.getAll(`${id}__keeper`);
  const jerseys = data.getAll(`${id}__jersey`);
  const rows = names.flatMap((n, i) => {
    const name = String(n).trim();
    if (!name) return [];
    const jersey = String(jerseys[i] ?? "").trim();
    return [{ name, keeper: keepers[i] === "1", jersey: jersey || null }];
  });
  return rows.map((r, i) => ({ ...r, role: squadRoleAt(i) }));
}

/** The same checks the database makes, so people see them before sending. */
function squadProblem(data: FormData, field: FormField, rows: SquadRow[]) {
  const names = data.getAll(`${field.id}__name`).map((n) => String(n).trim());
  if (rows.length && (!names[0] || !names[1]))
    return "Fill in the captain (row 1) and the vice-captain (row 2).";
  if (rows.length > squadMax(field)) return `Add at most ${squadMax(field)} players.`;
  const bad = rows.find((r) => r.jersey && !/^\d{1,3}$/.test(r.jersey));
  if (bad) return `The jersey number for ${bad.name} should be a number up to 999.`;
  const seen = new Set<string>();
  for (const r of rows) {
    if (!r.jersey) continue;
    if (seen.has(r.jersey)) return `Two players have jersey number ${r.jersey}.`;
    seen.add(r.jersey);
  }
  return null;
}

/**
 * A list of players. Row 1 is the captain and row 2 the vice-captain (fixed);
 * the rest are players. Anyone can be ticked as wicket keeper.
 */
function SquadInput({ field }: { field: FormField }) {
  const id = `q-${field.id}`;
  const max = squadMax(field);
  const start = Math.min(11, max);
  const [keys, setKeys] = useState(() => Array.from({ length: start }, (_, i) => i));
  const [next, setNext] = useState(start);
  const [keepers, setKeepers] = useState<Set<number>>(new Set());

  return (
    <fieldset className="space-y-2" aria-describedby={field.help ? `${id}-help` : undefined}>
      <legend className="text-sm font-semibold">
        {field.label || "Squad list"}
        {field.required && (
          <span className="ml-0.5 text-red-600" aria-hidden>
            *
          </span>
        )}
      </legend>
      <Help id={`${id}-help`} text={field.help} />
      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full min-w-[34rem] text-left text-sm">
          <thead className="bg-muted/70 text-xs font-semibold text-muted-foreground uppercase">
            <tr>
              <th className="w-10 px-3 py-2">#</th>
              <th className="px-2 py-2">Player name</th>
              <th className="w-32 px-2 py-2">Role</th>
              <th className="w-28 px-2 py-2 text-center">Wicket keeper</th>
              <th className="w-24 px-2 py-2">Jersey no.</th>
              <th className="w-10 px-2 py-2">
                <span className="sr-only">Remove</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {keys.map((k, i) => {
              const role = squadRoleAt(i);
              const leader = i < 2;
              return (
                <tr key={k} className={cn("border-t border-border", leader && "bg-gold/10")}>
                  <td className="px-3 py-1.5 text-muted-foreground tabular-nums">{i + 1}</td>
                  <td className="px-2 py-1.5">
                    <Input
                      name={`${field.id}__name`}
                      aria-label={`${leader ? role : `Player ${i + 1}`} name`}
                      placeholder={leader ? `${role}'s name` : undefined}
                      maxLength={120}
                      autoComplete="off"
                      className="h-9"
                    />
                  </td>
                  <td className="px-2 py-1.5">
                    <span
                      className={cn(
                        "inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold",
                        leader ? "bg-navy text-white" : "bg-muted text-muted-foreground",
                      )}
                    >
                      {role}
                    </span>
                  </td>
                  <td className="px-2 py-1.5 text-center">
                    <input
                      type="checkbox"
                      aria-label={`Player ${i + 1} is wicket keeper`}
                      checked={keepers.has(k)}
                      onChange={(e) =>
                        setKeepers((s) => {
                          const n = new Set(s);
                          if (e.target.checked) n.add(k);
                          else n.delete(k);
                          return n;
                        })
                      }
                      className="size-4 accent-primary"
                    />
                    <input
                      type="hidden"
                      name={`${field.id}__keeper`}
                      value={keepers.has(k) ? "1" : "0"}
                    />
                  </td>
                  <td className="px-2 py-1.5">
                    <Input
                      name={`${field.id}__jersey`}
                      aria-label={`Player ${i + 1} jersey number`}
                      inputMode="numeric"
                      pattern="[0-9]{1,3}"
                      maxLength={3}
                      autoComplete="off"
                      className="h-9"
                    />
                  </td>
                  <td className="px-2 py-1.5">
                    {!leader && (
                      <button
                        type="button"
                        aria-label={`Remove player ${i + 1}`}
                        onClick={() => setKeys((ks) => ks.filter((x) => x !== k))}
                        className="rounded-md p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground"
                      >
                        <X className="size-4" />
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={keys.length >= max}
          onClick={() => {
            setKeys((ks) => [...ks, next]);
            setNext((n) => n + 1);
          }}
        >
          <Plus aria-hidden /> Add player
        </Button>
        <p className="text-xs text-muted-foreground">
          Up to {max} players. Row 1 is the captain, row 2 the vice-captain. Empty rows are skipped;
          jersey numbers can't repeat.
        </p>
      </div>
    </fieldset>
  );
}
