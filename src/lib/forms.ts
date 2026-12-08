// Registration forms built in Admin > Forms and filled in at /forms/<slug>.
// The database (public.submit_form) checks every answer again.

import { queryOptions } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";

export type ClubForm = Tables<"forms">;
export type FormSubmission = Tables<"form_submissions">;

export const FORM_UPLOADS_BUCKET = "form-uploads";
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

export const fieldTypes = [
  "heading",
  "text",
  "textarea",
  "email",
  "phone",
  "number",
  "date",
  "select",
  "checkbox",
  "file",
  "squad",
] as const;
export type FieldType = (typeof fieldTypes)[number];

export const fieldTypeLabels: Record<FieldType, string> = {
  heading: "Section heading",
  text: "Short text",
  textarea: "Long text",
  email: "Email",
  phone: "Phone",
  number: "Number",
  date: "Date",
  select: "Dropdown",
  checkbox: "Tick box",
  file: "Photo / PDF upload",
  squad: "Squad list",
};

/**
 * A squad list: the first player is the captain, the second the vice-captain and
 * the rest players. Anyone can also be the wicket keeper.
 * ("Wicket Keeper" as a role is from responses sent before the tick existed.)
 */
export type SquadRole = "Captain" | "Vice-Captain" | "Player" | "Wicket Keeper";
export type SquadRow = { name: string; role: SquadRole; keeper?: boolean; jersey: string | null };
export const MAX_SQUAD_ROWS = 40;
export const DEFAULT_SQUAD_MAX = 15;

export function squadRoleAt(index: number): SquadRole {
  return index === 0 ? "Captain" : index === 1 ? "Vice-Captain" : "Player";
}

/** The maximum number of players for a squad question (2 to 40). */
export function squadMax(field: Pick<FormField, "max">) {
  return Math.min(MAX_SQUAD_ROWS, Math.max(2, field.max ?? MAX_SQUAD_ROWS));
}

export function isKeeper(r: SquadRow) {
  return r.keeper === true || r.role === "Wicket Keeper";
}

/** "Captain", "Vice-Captain, Wicket Keeper", "Wicket Keeper", "Player" */
export function squadRoleText(r: SquadRow) {
  const role = r.role === "Wicket Keeper" ? "Player" : r.role;
  if (!isKeeper(r)) return role;
  return role === "Player" ? "Wicket Keeper" : `${role}, Wicket Keeper`;
}

export type FileAccept = "image" | "pdf" | "both";

export const acceptLabels: Record<FileAccept, string> = {
  image: "Photo (PNG, JPG, WebP)",
  pdf: "PDF",
  both: "Photo or PDF",
};

const acceptTypes: Record<FileAccept, string[]> = {
  image: ["image/png", "image/jpeg", "image/webp"],
  pdf: ["application/pdf"],
  both: ["image/png", "image/jpeg", "image/webp", "application/pdf"],
};

const extensions: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

export type FormField = {
  id: string;
  type: FieldType;
  label: string;
  required: boolean;
  help?: string;
  options?: string[];
  accept?: FileAccept;
  /** Squad list: the most players a team may add. */
  max?: number;
};

export type FileValue = { path: string; name: string; type: string; size: number };
export type SavedAnswer = {
  id: string;
  type: FieldType;
  label: string;
  value: string | boolean | FileValue | SquadRow[] | null;
};

export function isSquad(value: SavedAnswer["value"]): value is SquadRow[] {
  return Array.isArray(value);
}

export function isFileValue(value: SavedAnswer["value"]): value is FileValue {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

/** "7 Rakib Hasan (Captain)" */
export function squadRowText(r: SquadRow) {
  const role = squadRoleText(r);
  return `${r.jersey ? `#${r.jersey} ` : ""}${r.name}${role !== "Player" ? ` (${role})` : ""}`;
}

export function newFieldId() {
  return Math.random().toString(36).slice(2, 10);
}

/** Reads the fields column, dropping anything malformed. */
export function formFields(form: Pick<ClubForm, "fields">): FormField[] {
  if (!Array.isArray(form.fields)) return [];
  return form.fields.flatMap((raw) => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return [];
    const f = raw as Record<string, unknown>;
    if (typeof f.id !== "string" || !fieldTypes.includes(f.type as FieldType)) return [];
    return [
      {
        id: f.id,
        type: f.type as FieldType,
        label: typeof f.label === "string" ? f.label : "",
        required: f.required === true,
        help: typeof f.help === "string" && f.help ? f.help : undefined,
        options: Array.isArray(f.options)
          ? f.options.filter((o): o is string => typeof o === "string")
          : undefined,
        accept: ["image", "pdf", "both"].includes(f.accept as string)
          ? (f.accept as FileAccept)
          : undefined,
        max: typeof f.max === "number" && Number.isFinite(f.max) ? Math.round(f.max) : undefined,
      },
    ];
  });
}

export function acceptAttribute(accept: FileAccept = "both") {
  return acceptTypes[accept].join(",");
}

const acceptProblems: Record<FileAccept, string> = {
  image: "Use a PNG, JPG or WebP photo.",
  pdf: "Use a PDF file.",
  both: "Use a photo (PNG, JPG or WebP) or a PDF.",
};

export function checkUpload(file: File, accept: FileAccept = "both") {
  if (!acceptTypes[accept].includes(file.type)) return acceptProblems[accept];
  if (file.size > MAX_UPLOAD_BYTES) return "The file is bigger than 10 MB.";
  return null;
}

/** Uploads a file for a form and returns what the response stores. */
export async function uploadFormFile(formId: string, file: File): Promise<FileValue> {
  const path = `${formId}/${crypto.randomUUID()}.${extensions[file.type]}`;
  const { error } = await supabase.storage
    .from(FORM_UPLOADS_BUCKET)
    .upload(path, file, { contentType: file.type, upsert: false });
  if (error) throw new Error(`“${file.name}” couldn't be uploaded: ${error.message}`);
  return { path, name: file.name.slice(0, 200), type: file.type, size: file.size };
}

/** A short-lived link to an uploaded file (form admins only). */
export async function formFileUrl(path: string, download?: string) {
  const { data, error } = await supabase.storage
    .from(FORM_UPLOADS_BUCKET)
    .createSignedUrl(path, 60 * 10, download ? { download } : undefined);
  if (error) throw new Error(error.message);
  return data.signedUrl;
}

export function openFormQuery(slug: string) {
  return queryOptions({
    queryKey: ["forms", "public", slug],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("forms")
        .select("*")
        .eq("slug", slug)
        .eq("is_open", true)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
}

export function formatFileSize(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** An answer as plain text, for tables and CSV. */
export function answerText(answer: SavedAnswer) {
  const v = answer.value;
  if (v === null || v === undefined || v === "") return "";
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (isSquad(v)) return v.map(squadRowText).join("; ");
  if (typeof v === "object") return v.name;
  if (answer.type === "date" && /^\d{4}-\d{2}-\d{2}$/.test(v)) {
    const [y, m, d] = v.split("-");
    return `${Number(d)}.${Number(m)}.${y}`;
  }
  return v;
}

export function savedAnswers(submission: Pick<FormSubmission, "answers">): SavedAnswer[] {
  return Array.isArray(submission.answers) ? (submission.answers as unknown as SavedAnswer[]) : [];
}

/** The public address of a form on this site. */
export function formLink(slug: string) {
  return `${window.location.origin}/forms/${slug}`;
}
