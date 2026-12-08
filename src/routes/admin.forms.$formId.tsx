import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  AlignLeft,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  AtSign,
  CalendarDays,
  CheckSquare,
  ChevronDown,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileUp,
  Hash,
  Heading,
  ListChecks,
  Phone,
  Plus,
  Save,
  Trash2,
  Type,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { FormatToolbar } from "@/components/admin/FormatToolbar";
import { Badge, Empty, LoadError, Loading, ModuleOnly } from "@/components/admin/ui";
import { FormView } from "@/components/forms/FormView";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { describeError, unwrap } from "@/lib/admin";
import {
  acceptLabels,
  answerText,
  FORM_UPLOADS_BUCKET,
  fieldTypeLabels,
  fieldTypes,
  formatFileSize,
  formFields,
  formFileUrl,
  DEFAULT_SQUAD_MAX,
  formLink,
  isFileValue,
  MAX_SQUAD_ROWS,
  squadMax,
  squadRoleText,
  isSquad,
  newFieldId,
  savedAnswers,
  type ClubForm,
  type FieldType,
  type FileAccept,
  type FileValue,
  type FormField,
  type FormSubmission,
  type SquadRow,
} from "@/lib/forms";
import { checkImage } from "@/lib/players";
import { removeSiteMedia, siteMediaUrl, uploadSiteMedia } from "@/lib/site-content";
import { cn, copyText } from "@/lib/utils";

type Tab = "build" | "responses";

export const Route = createFileRoute("/admin/forms/$formId")({
  validateSearch: (search: Record<string, unknown>): { tab?: Tab } =>
    search.tab === "responses" ? { tab: "responses" } : {},
  component: () => (
    <ModuleOnly module="forms">
      <FormEditorPage />
    </ModuleOnly>
  ),
});

const typeIcons: Record<FieldType, LucideIcon> = {
  heading: Heading,
  text: Type,
  textarea: AlignLeft,
  email: AtSign,
  phone: Phone,
  number: Hash,
  date: CalendarDays,
  select: ListChecks,
  checkbox: CheckSquare,
  file: FileUp,
  squad: UsersRound,
};

function useFormData(formId: string) {
  return useQuery({
    queryKey: ["forms", "admin", formId],
    queryFn: async () => {
      const [form, submissions] = await Promise.all([
        supabase.from("forms").select("*").eq("id", formId).maybeSingle(),
        supabase
          .from("form_submissions")
          .select("*")
          .eq("form_id", formId)
          .order("created_at", { ascending: false }),
      ]);
      return { form: unwrap(form), submissions: unwrap(submissions) };
    },
  });
}

function FormEditorPage() {
  const { formId } = Route.useParams();
  const { tab = "build" } = Route.useSearch();
  const navigate = useNavigate();
  const { data, isPending, error } = useFormData(formId);

  if (isPending) return <Loading />;
  if (error) return <LoadError error={error} />;
  if (!data.form)
    return (
      <Empty>
        This form was deleted.{" "}
        <Link to="/admin/forms" className="font-semibold text-primary underline">
          Back to forms
        </Link>
      </Empty>
    );

  const fresh = data.submissions.filter((s) => !s.reviewed).length;
  return (
    <div className="max-w-7xl">
      <Link
        to="/admin/forms"
        className="inline-flex items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden /> All forms
      </Link>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <h1 className="text-3xl text-navy">{data.form.title}</h1>
        {data.form.is_open ? <Badge tone="good">Open</Badge> : <Badge>Closed</Badge>}
      </div>

      <div
        className="mt-5 inline-flex rounded-lg border border-border bg-secondary p-1"
        role="tablist"
      >
        {(
          [
            ["build", "Build"],
            ["responses", `Responses (${data.submissions.length})`],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() =>
              navigate({
                to: "/admin/forms/$formId",
                params: { formId },
                search: key === "build" ? {} : { tab: key },
                replace: true,
              })
            }
            className={cn(
              "rounded-md px-4 py-1.5 text-sm font-semibold text-muted-foreground transition",
              tab === key && "bg-card text-foreground shadow-sm",
            )}
          >
            {label}
            {key === "responses" && fresh > 0 && (
              <span className="ml-1.5 rounded-full bg-amber-100 px-1.5 text-xs text-amber-800">
                {fresh} new
              </span>
            )}
          </button>
        ))}
      </div>

      <div className="mt-6">
        {tab === "build" ? (
          <Builder key={data.form.updated_at} form={data.form} />
        ) : (
          <Responses form={data.form} submissions={data.submissions} />
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Build
// ---------------------------------------------------------------------------

type Draft = {
  title: string;
  subtitle: string;
  intro: string;
  success_message: string;
  slug: string;
  is_open: boolean;
  fields: FormField[];
};

function draftOf(form: ClubForm): Draft {
  return {
    title: form.title,
    subtitle: form.subtitle ?? "",
    intro: form.intro ?? "",
    success_message: form.success_message ?? "",
    slug: form.slug,
    is_open: form.is_open,
    fields: formFields(form),
  };
}

function Builder({ form }: { form: ClubForm }) {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<Draft>(() => draftOf(form));
  const [bannerFile, setBannerFile] = useState<File | null>(null);
  const [removeBanner, setRemoveBanner] = useState(false);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(false);

  const bannerPreview = useMemo(
    () => (bannerFile ? URL.createObjectURL(bannerFile) : null),
    [bannerFile],
  );
  useEffect(
    () => () => void (bannerPreview && URL.revokeObjectURL(bannerPreview)),
    [bannerPreview],
  );

  const dirty =
    bannerFile !== null || removeBanner || JSON.stringify(draft) !== JSON.stringify(draftOf(form));

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    setDraft((d) => ({ ...d, [key]: value }));
  const setField = (index: number, patch: Partial<FormField>) =>
    setDraft((d) => ({
      ...d,
      fields: d.fields.map((f, i) => (i === index ? { ...f, ...patch } : f)),
    }));
  const moveField = (index: number, by: number) =>
    setDraft((d) => {
      const fields = [...d.fields];
      const [f] = fields.splice(index, 1);
      fields.splice(index + by, 0, f);
      return { ...d, fields };
    });
  const addField = (type: FieldType) =>
    setDraft((d) => ({
      ...d,
      fields: [
        ...d.fields,
        {
          id: newFieldId(),
          type,
          label: "",
          required: false,
          ...(type === "select" ? { options: ["Option 1", "Option 2"] } : {}),
          ...(type === "file" ? { accept: "both" as FileAccept } : {}),
          ...(type === "squad" ? { label: "Squad", required: true, max: DEFAULT_SQUAD_MAX } : {}),
        },
      ],
    }));

  async function save() {
    setProblem(null);
    const title = draft.title.trim();
    if (!title) return setProblem("Add a title.");
    for (const [i, f] of draft.fields.entries()) {
      if (!f.label.trim())
        return setProblem(`Question ${i + 1} (${fieldTypeLabels[f.type]}) needs a label.`);
      if (f.type === "select" && !(f.options ?? []).some((o) => o.trim()))
        return setProblem(`“${f.label}” needs at least one choice.`);
    }
    if (bannerFile) {
      const issue = checkImage(bannerFile);
      if (issue) return setProblem(issue);
    }

    setSaving(true);
    let bannerPath = removeBanner ? null : form.banner_path;
    try {
      if (bannerFile) bannerPath = await uploadSiteMedia("forms", bannerFile);
      const fields = draft.fields.map((f) => ({
        id: f.id,
        type: f.type,
        label: f.label.trim(),
        required: f.type === "heading" ? false : f.required,
        ...(f.help?.trim() ? { help: f.help.trim() } : {}),
        ...(f.type === "select"
          ? { options: [...new Set((f.options ?? []).map((o) => o.trim()).filter(Boolean))] }
          : {}),
        ...(f.type === "file" ? { accept: f.accept ?? "both" } : {}),
        ...(f.type === "squad" ? { max: squadMax(f) } : {}),
      }));
      const { error } = await supabase
        .from("forms")
        .update({
          title,
          subtitle: draft.subtitle.trim() || null,
          intro: draft.intro.trim() || null,
          success_message: draft.success_message.trim() || null,
          slug: draft.slug.trim() || form.slug,
          is_open: draft.is_open,
          banner_path: bannerPath,
          fields: fields as unknown as NonNullable<Json>,
        })
        .eq("id", form.id);
      if (error) {
        if (bannerFile) await removeSiteMedia(bannerPath);
        return setProblem(describeError(error));
      }
      if (form.banner_path && form.banner_path !== bannerPath)
        await removeSiteMedia(form.banner_path);
      await queryClient.invalidateQueries({ queryKey: ["forms"] });
      toast.success(draft.is_open ? "Saved. The form is open." : "Saved");
    } catch (e) {
      setProblem(e instanceof Error ? e.message : "Couldn't save.");
    } finally {
      setSaving(false);
    }
  }

  const previewForm = {
    id: form.id,
    title: draft.title,
    subtitle: draft.subtitle || null,
    intro: draft.intro || null,
    banner_path: removeBanner ? null : form.banner_path,
    success_message: draft.success_message || null,
    fields: draft.fields as unknown as NonNullable<Json>,
  };
  const previewBanner = bannerPreview ?? (removeBanner ? null : undefined);

  return (
    <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="min-w-0 space-y-6">
        {/* Save bar */}
        <div className="sticky top-0 z-10 -mx-1 flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card/95 p-3 shadow-sm backdrop-blur">
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input
              type="checkbox"
              checked={draft.is_open}
              onChange={(e) => set("is_open", e.target.checked)}
              className="size-4 accent-primary"
            />
            Open for responses
          </label>
          <span className="text-xs text-muted-foreground">
            {dirty ? "Unsaved changes" : "All changes saved"}
          </span>
          <div className="ml-auto flex gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="xl:hidden"
              onClick={() => setShowPreview((v) => !v)}
            >
              <Eye aria-hidden /> {showPreview ? "Hide preview" : "Preview"}
            </Button>
            <Button type="button" size="sm" onClick={save} disabled={saving || !dirty}>
              <Save aria-hidden /> {saving ? "Saving…" : "Save"}
            </Button>
          </div>
          {problem && (
            <p role="alert" className="w-full text-sm font-medium text-red-700">
              {problem}
            </p>
          )}
        </div>

        {showPreview && (
          <div className="xl:hidden">
            <FormView form={previewForm} preview bannerUrl={previewBanner} />
          </div>
        )}

        <Section title="Top of the form">
          <div className="space-y-1.5">
            <Label className="text-sm font-semibold">Banner photo</Label>
            <div className="flex flex-wrap items-center gap-3">
              {(bannerPreview || (!removeBanner && form.banner_path)) && (
                <img
                  src={bannerPreview ?? siteMediaUrl(form.banner_path) ?? ""}
                  alt=""
                  className="h-16 w-48 rounded-md object-cover"
                />
              )}
              <label className="cursor-pointer">
                <span className="inline-flex h-9 items-center rounded-md border border-border bg-card px-3 text-sm font-semibold hover:bg-secondary">
                  {form.banner_path || bannerFile ? "Change photo" : "Choose photo"}
                </span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="sr-only"
                  onChange={(e) => {
                    const file = e.target.files?.[0] ?? null;
                    if (file) {
                      const issue = checkImage(file);
                      if (issue) {
                        toast.error(issue);
                        return;
                      }
                    }
                    setBannerFile(file);
                    setRemoveBanner(false);
                    e.target.value = "";
                  }}
                />
              </label>
              {(bannerFile || (form.banner_path && !removeBanner)) && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="text-destructive"
                  onClick={() => {
                    setBannerFile(null);
                    setRemoveBanner(!!form.banner_path);
                  }}
                >
                  Remove
                </Button>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              Wide landscape photo, shown across the top (3:1). PNG, JPG or WebP, max 5 MB.
            </p>
          </div>
          <TextInput
            label="Title"
            value={draft.title}
            onChange={(v) => set("title", v)}
            max={150}
          />
          <TextArea
            label="Subtitle (optional)"
            value={draft.subtitle}
            onChange={(v) => set("subtitle", v)}
            max={1000}
            rows={2}
            format="inline"
            help="Select text and use the buttons for bold, italic or underline. Press Enter for a new line."
          />
          <TextArea
            label="Introduction (optional)"
            value={draft.intro}
            onChange={(v) => set("intro", v)}
            max={5000}
            rows={6}
            format="blocks"
            help="Shown above the questions. Leave a blank line between paragraphs. Web addresses become links."
          />
        </Section>

        <Section title={`Questions (${draft.fields.length})`}>
          {draft.fields.length === 0 && (
            <p className="text-sm text-muted-foreground">No questions yet. Add one below.</p>
          )}
          <ol className="space-y-3">
            {draft.fields.map((field, i) => (
              <FieldEditor
                key={field.id}
                index={i}
                field={field}
                isFirst={i === 0}
                isLast={i === draft.fields.length - 1}
                onChange={(patch) => setField(i, patch)}
                onMove={(by) => moveField(i, by)}
                onCopy={() =>
                  setDraft((d) => {
                    const fields = [...d.fields];
                    fields.splice(i + 1, 0, { ...field, id: newFieldId() });
                    return { ...d, fields };
                  })
                }
                onRemove={() =>
                  setDraft((d) => ({ ...d, fields: d.fields.filter((_, j) => j !== i) }))
                }
              />
            ))}
          </ol>
          <div>
            <p className="mb-2 text-sm font-semibold">Add a question</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
              {fieldTypes.map((type) => {
                const Icon = typeIcons[type];
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => addField(type)}
                    className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-left text-sm font-medium transition hover:border-primary/50 hover:bg-secondary"
                  >
                    <Icon className="size-4 shrink-0 text-primary" aria-hidden />
                    <span className="truncate">{fieldTypeLabels[type]}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </Section>

        <Section title="After sending">
          <TextArea
            label="Thank-you message (optional)"
            value={draft.success_message}
            onChange={(v) => set("success_message", v)}
            max={1000}
            format="inline"
            help="Shown after someone sends the form. Default: “Your form has been sent to Nordic Capitals.”"
          />
          <div className="space-y-1.5">
            <TextInput
              label="Page address"
              value={draft.slug}
              onChange={(v) => set("slug", v)}
              max={80}
              help="Lowercase letters, numbers and dashes. Changing it breaks links already shared."
            />
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <span className="font-mono text-muted-foreground">/forms/{form.slug}</span>
              <button
                type="button"
                className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
                onClick={async () => {
                  if (await copyText(formLink(form.slug))) toast.success("Link copied");
                }}
              >
                <Copy className="size-3.5" aria-hidden /> Copy link
              </button>
              {form.is_open && (
                <a
                  href={`/forms/${form.slug}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
                >
                  <ExternalLink className="size-3.5" aria-hidden /> Open form
                </a>
              )}
            </div>
            {!form.is_open && (
              <p className="text-xs text-amber-700">
                The link works once the form is open and saved.
              </p>
            )}
          </div>
        </Section>
      </div>

      <div className="hidden min-w-0 xl:block">
        <div className="sticky top-4 max-h-[calc(100vh-2rem)] overflow-y-auto rounded-2xl bg-secondary/60 p-4">
          <p className="mb-3 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            <Eye className="size-3.5" aria-hidden /> Live preview
          </p>
          <FormView form={previewForm} preview bannerUrl={previewBanner} />
        </div>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-border bg-card p-5 shadow-sm">
      <h2 className="mb-4 text-lg text-navy">{title}</h2>
      <div className="space-y-4">{children}</div>
    </section>
  );
}

function TextInput({
  label,
  value,
  onChange,
  max,
  help,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  max: number;
  help?: string;
  placeholder?: string;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-semibold">{label}</span>
      <Input
        value={value}
        maxLength={max}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
      {help && <span className="block text-xs text-muted-foreground">{help}</span>}
    </label>
  );
}

function TextArea({
  label,
  value,
  onChange,
  max,
  help,
  rows = 4,
  format,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  max: number;
  help?: string;
  rows?: number;
  /** Formatting buttons: "inline" (bold, italic, underline) or "blocks" (also headings, lists). */
  format?: "inline" | "blocks";
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const id = useId();
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-semibold">
        {label}
      </label>
      <div>
        {format && <FormatToolbar target={ref} onChange={onChange} blocks={format === "blocks"} />}
        <textarea
          id={id}
          ref={ref}
          value={value}
          maxLength={max}
          rows={rows}
          onChange={(e) => onChange(e.target.value)}
          className={cn("field-control py-2.5", format && "rounded-t-none")}
        />
      </div>
      {help && <span className="block text-xs text-muted-foreground">{help}</span>}
    </div>
  );
}

function FieldEditor({
  index,
  field,
  isFirst,
  isLast,
  onChange,
  onMove,
  onCopy,
  onRemove,
}: {
  index: number;
  field: FormField;
  isFirst: boolean;
  isLast: boolean;
  onChange: (patch: Partial<FormField>) => void;
  onMove: (by: number) => void;
  onCopy: () => void;
  onRemove: () => void;
}) {
  const Icon = typeIcons[field.type];
  const heading = field.type === "heading";
  return (
    <li
      className={cn(
        "rounded-lg border border-border bg-background p-4",
        heading && "border-l-4 border-l-primary",
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="grid size-7 place-items-center rounded-md bg-primary/10 text-primary">
          <Icon className="size-4" aria-hidden />
        </span>
        <span className="text-xs font-semibold text-muted-foreground">{index + 1}.</span>
        <select
          aria-label="Question type"
          value={field.type}
          onChange={(e) => {
            const type = e.target.value as FieldType;
            onChange({
              type,
              ...(type === "select" && !field.options?.length
                ? { options: ["Option 1", "Option 2"] }
                : {}),
              ...(type === "file" && !field.accept ? { accept: "both" as FileAccept } : {}),
            });
          }}
          className="field-control h-8 w-auto py-0 text-sm"
        >
          {fieldTypes.map((t) => (
            <option key={t} value={t}>
              {fieldTypeLabels[t]}
            </option>
          ))}
        </select>
        <div className="ml-auto flex items-center">
          <IconButton label="Move up" disabled={isFirst} onClick={() => onMove(-1)}>
            <ArrowUp className="size-4" />
          </IconButton>
          <IconButton label="Move down" disabled={isLast} onClick={() => onMove(1)}>
            <ArrowDown className="size-4" />
          </IconButton>
          <IconButton label="Duplicate" onClick={onCopy}>
            <Copy className="size-4" />
          </IconButton>
          <IconButton label="Delete question" onClick={onRemove} danger>
            <Trash2 className="size-4" />
          </IconButton>
        </div>
      </div>

      <div className="mt-3 grid gap-3">
        <Input
          aria-label={heading ? "Heading" : "Question"}
          placeholder={heading ? "Section heading, e.g. About you" : "Question, e.g. Date of birth"}
          value={field.label}
          maxLength={200}
          onChange={(e) => onChange({ label: e.target.value })}
          className={cn(heading && "font-semibold")}
        />
        <Input
          aria-label="Help text"
          placeholder={heading ? "Text under the heading (optional)" : "Help text (optional)"}
          value={field.help ?? ""}
          maxLength={300}
          onChange={(e) => onChange({ help: e.target.value })}
          className="h-9 text-sm"
        />
        {field.type === "select" && (
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-muted-foreground">
              Choices, one per line
            </span>
            <textarea
              rows={Math.max(3, (field.options?.length ?? 0) + 1)}
              value={(field.options ?? []).join("\n")}
              onChange={(e) => onChange({ options: e.target.value.split("\n") })}
              className="field-control py-2 text-sm"
            />
          </label>
        )}
        {field.type === "squad" && (
          <label className="flex flex-wrap items-center gap-2 text-sm">
            <span className="font-semibold text-muted-foreground">Maximum players</span>
            <input
              type="number"
              min={2}
              max={MAX_SQUAD_ROWS}
              value={field.max ?? MAX_SQUAD_ROWS}
              onChange={(e) =>
                onChange({ max: e.target.value === "" ? undefined : Number(e.target.value) })
              }
              className="field-control h-8 w-20 py-0 text-sm"
            />
            <span className="text-xs text-muted-foreground">
              2–{MAX_SQUAD_ROWS}. Row 1 is the captain, row 2 the vice-captain.
            </span>
          </label>
        )}
        {field.type === "file" && (
          <label className="flex flex-wrap items-center gap-2 text-sm">
            <span className="font-semibold text-muted-foreground">Accept</span>
            <select
              value={field.accept ?? "both"}
              onChange={(e) => onChange({ accept: e.target.value as FileAccept })}
              className="field-control h-8 w-auto py-0 text-sm"
            >
              {(Object.keys(acceptLabels) as FileAccept[]).map((a) => (
                <option key={a} value={a}>
                  {acceptLabels[a]}
                </option>
              ))}
            </select>
            <span className="text-xs text-muted-foreground">max 10 MB</span>
          </label>
        )}
        {!heading && (
          <label className="flex items-center gap-2 text-sm font-medium">
            <input
              type="checkbox"
              checked={field.required}
              onChange={(e) => onChange({ required: e.target.checked })}
              className="size-4 accent-primary"
            />
            Required
          </label>
        )}
      </div>
    </li>
  );
}

function IconButton({
  label,
  onClick,
  disabled,
  danger,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "rounded-md p-1.5 text-muted-foreground transition hover:bg-secondary hover:text-foreground disabled:pointer-events-none disabled:opacity-30",
        danger && "hover:bg-red-50 hover:text-red-700",
      )}
    >
      {children}
    </button>
  );
}

// ---------------------------------------------------------------------------
// Responses
// ---------------------------------------------------------------------------

const dateTime = new Intl.DateTimeFormat("fi-FI", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "Europe/Helsinki",
});

function Responses({ form, submissions }: { form: ClubForm; submissions: FormSubmission[] }) {
  const [filter, setFilter] = useState<"all" | "new">("all");
  const shown = filter === "new" ? submissions.filter((s) => !s.reviewed) : submissions;

  if (submissions.length === 0)
    return (
      <Empty>
        No responses yet.{" "}
        {form.is_open
          ? "Share the form's link to start collecting them."
          : "Open the form under Build to start collecting them."}
      </Empty>
    );

  return (
    <div className="max-w-4xl space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="inline-flex rounded-lg border border-border bg-secondary p-1 text-sm">
          {(["all", "new"] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={cn(
                "rounded-md px-3 py-1 font-semibold text-muted-foreground",
                filter === f && "bg-card text-foreground shadow-sm",
              )}
            >
              {f === "all"
                ? `All (${submissions.length})`
                : `New (${submissions.filter((s) => !s.reviewed).length})`}
            </button>
          ))}
        </div>
        <Button
          size="sm"
          variant="secondary"
          className="ml-auto"
          onClick={() => downloadCsv(form, submissions)}
        >
          <Download aria-hidden /> Download CSV
        </Button>
      </div>
      {shown.length === 0 ? (
        <Empty>Nothing new. All responses are marked as seen.</Empty>
      ) : (
        <ul className="space-y-3">
          {shown.map((s, i) => (
            <ResponseCard
              key={s.id}
              submission={s}
              number={submissions.length - submissions.indexOf(s)}
              defaultOpen={i === 0 && !s.reviewed}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

function ResponseCard({
  submission,
  number,
  defaultOpen,
}: {
  submission: FormSubmission;
  number: number;
  defaultOpen: boolean;
}) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(defaultOpen);
  const answers = savedAnswers(submission).filter((a) => a.type !== "heading");
  const headline = answers
    .filter((a) => typeof a.value === "string" && a.value)
    .slice(0, 2)
    .map(answerText)
    .join(" · ");

  async function setReviewed(reviewed: boolean) {
    const { error } = await supabase
      .from("form_submissions")
      .update({ reviewed })
      .eq("id", submission.id);
    if (error) return toast.error(describeError(error));
    await queryClient.invalidateQueries({ queryKey: ["forms"] });
  }

  return (
    <li
      className={cn(
        "overflow-hidden rounded-xl border bg-card shadow-sm",
        submission.reviewed ? "border-border" : "border-amber-300",
      )}
    >
      <button
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          if (!open && !submission.reviewed) void setReviewed(true);
        }}
        aria-expanded={open}
        className="flex w-full items-center gap-3 p-4 text-left hover:bg-secondary/50"
      >
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary/10 text-sm font-bold text-primary">
          {number}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold text-navy">{headline || "Response"}</span>
          <span className="block text-xs text-muted-foreground">
            {dateTime.format(new Date(submission.created_at))}
          </span>
        </span>
        {!submission.reviewed && <Badge tone="warn">New</Badge>}
        <ChevronDown
          className={cn("size-5 text-muted-foreground transition", open && "rotate-180")}
          aria-hidden
        />
      </button>
      {open && (
        <div className="border-t border-border p-4">
          <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-[minmax(0,14rem)_1fr]">
            {answers.map((a) => (
              <div key={a.id} className="contents">
                <dt className="text-sm font-semibold text-muted-foreground">{a.label}</dt>
                <dd className="min-w-0 break-words text-sm">
                  {isFileValue(a.value) ? (
                    <FileAnswer file={a.value} />
                  ) : isSquad(a.value) ? (
                    <SquadAnswer rows={a.value} />
                  ) : (
                    answerText(a) || <span className="text-muted-foreground">—</span>
                  )}
                </dd>
              </div>
            ))}
          </dl>
          <div className="mt-4 flex flex-wrap gap-2 border-t border-border pt-4">
            <Button size="sm" variant="secondary" onClick={() => setReviewed(!submission.reviewed)}>
              {submission.reviewed ? "Mark as new" : "Mark as seen"}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="ml-auto text-destructive"
              onClick={async () => {
                if (!window.confirm("Delete this response and its files? This can't be undone."))
                  return;
                const files = savedAnswers(submission)
                  .map((a) => a.value)
                  .filter(isFileValue)
                  .map((v) => v.path);
                if (files.length) await supabase.storage.from(FORM_UPLOADS_BUCKET).remove(files);
                const { error } = await supabase
                  .from("form_submissions")
                  .delete()
                  .eq("id", submission.id);
                if (error) return toast.error(describeError(error));
                await queryClient.invalidateQueries({ queryKey: ["forms"] });
                toast.success("Response deleted");
              }}
            >
              <Trash2 aria-hidden /> Delete
            </Button>
          </div>
        </div>
      )}
    </li>
  );
}

function SquadAnswer({ rows }: { rows: SquadRow[] }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table className="w-full text-left text-sm">
        <thead className="bg-muted/70 text-xs text-muted-foreground uppercase">
          <tr>
            <th className="px-3 py-2">#</th>
            <th className="px-3 py-2">Player</th>
            <th className="px-3 py-2">Role</th>
            <th className="px-3 py-2 text-right">Jersey</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-t border-border">
              <td className="px-3 py-1.5 text-muted-foreground">{i + 1}</td>
              <td className="px-3 py-1.5 font-medium">{r.name}</td>
              <td className="px-3 py-1.5">{squadRoleText(r)}</td>
              <td className="px-3 py-1.5 text-right tabular-nums">{r.jersey ?? "–"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function FileAnswer({ file }: { file: FileValue }) {
  const isImage = file.type.startsWith("image/");
  const { data: thumb } = useQuery({
    queryKey: ["forms", "file", file.path],
    queryFn: () => formFileUrl(file.path),
    enabled: isImage,
    staleTime: 5 * 60 * 1000,
  });

  async function open(download: boolean) {
    // Open the tab now, so the browser doesn't block it as a pop-up.
    const tab = download ? null : window.open("", "_blank");
    try {
      const url = await formFileUrl(file.path, download ? file.name : undefined);
      if (tab) tab.location.href = url;
      else window.location.href = url;
    } catch (e) {
      tab?.close();
      toast.error(e instanceof Error ? e.message : "Couldn't open the file.");
    }
  }

  return (
    <div className="flex items-center gap-3">
      {isImage && thumb ? (
        <img src={thumb} alt="" className="size-16 rounded-md border border-border object-cover" />
      ) : (
        <span className="grid size-16 place-items-center rounded-md border border-border bg-secondary text-xs font-bold text-muted-foreground">
          {file.type === "application/pdf" ? "PDF" : "FILE"}
        </span>
      )}
      <div className="min-w-0">
        <p className="truncate font-medium">{file.name}</p>
        <p className="text-xs text-muted-foreground">{formatFileSize(file.size)}</p>
        <div className="mt-1 flex gap-3 text-xs font-semibold text-primary">
          <button type="button" className="hover:underline" onClick={() => open(false)}>
            Open
          </button>
          <button type="button" className="hover:underline" onClick={() => open(true)}>
            Download
          </button>
        </div>
      </div>
    </div>
  );
}

function csvCell(value: string) {
  return /[",\n;]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

function downloadCsv(form: ClubForm, submissions: FormSubmission[]) {
  // Columns: the form's questions now, then any only older responses have.
  const columns = new Map<string, string>();
  for (const f of formFields(form)) if (f.type !== "heading") columns.set(f.id, f.label);
  for (const s of submissions)
    for (const a of savedAnswers(s))
      if (a.type !== "heading" && !columns.has(a.id)) columns.set(a.id, a.label);

  const rows = [
    ["Sent", ...columns.values()],
    ...submissions.map((s) => {
      const byId = new Map(savedAnswers(s).map((a) => [a.id, a]));
      return [
        dateTime.format(new Date(s.created_at)),
        ...[...columns.keys()].map((id) => {
          const a = byId.get(id);
          return a ? answerText(a) : "";
        }),
      ];
    }),
  ];
  const csv = "﻿" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `${form.slug}-responses.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
