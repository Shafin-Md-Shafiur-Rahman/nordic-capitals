import { FileText, ImageUp, Upload, X } from "lucide-react";
import { useEffect, useState, type Ref } from "react";

import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

function sizeText(bytes: number) {
  return bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/**
 * A file picker that looks the same everywhere: a dashed box with an icon,
 * the chosen file's name, size and (for images) a small preview. The real
 * input stays in the form, so the form submits the file as usual.
 */
export function FileInput({
  id,
  name,
  accept,
  required,
  disabled,
  describedBy,
  hint,
  inputRef,
  onFile,
  file: controlled,
  previewUrl,
}: {
  id: string;
  name?: string;
  accept?: string;
  required?: boolean;
  disabled?: boolean;
  describedBy?: string;
  /** e.g. "PNG, JPG or WebP, max 5 MB" */
  hint?: string;
  inputRef?: Ref<HTMLInputElement>;
  /** Called with the chosen file (or null when cleared). */
  onFile?: (file: File | null, input: HTMLInputElement) => void;
  /** Show this file instead of the one in the input (e.g. after cropping). */
  file?: File | null;
  /** Show this picture instead of making one from the file. */
  previewUrl?: string | null;
}) {
  const [chosen, setChosen] = useState<File | null>(null);
  const [input, setInput] = useState<HTMLInputElement | null>(null);
  const file = controlled === undefined ? chosen : controlled;
  const [objectUrl, setObjectUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!file || !file.type.startsWith("image/") || previewUrl) {
      setObjectUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setObjectUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file, previewUrl]);

  const preview = previewUrl ?? objectUrl;
  const image = accept ? /image/.test(accept) && !/pdf/.test(accept) : false;
  const Icon = image ? ImageUp : Upload;

  function setRef(el: HTMLInputElement | null) {
    setInput(el);
    if (typeof inputRef === "function") inputRef(el);
    else if (inputRef) (inputRef as { current: HTMLInputElement | null }).current = el;
  }

  return (
    <div className="relative">
      <label
        htmlFor={id}
        className={cn(
          "flex min-h-16 cursor-pointer items-center gap-3 rounded-lg border-2 border-dashed px-3 py-2.5 transition-colors",
          file
            ? "border-emerald-300 bg-emerald-50/60 hover:bg-emerald-50"
            : "border-input bg-muted/40 hover:border-primary/50 hover:bg-muted",
          disabled && "pointer-events-none opacity-60",
        )}
      >
        {preview ? (
          <img src={preview} alt="" className="size-12 shrink-0 rounded-md object-cover" />
        ) : (
          <span
            className={cn(
              "grid size-12 shrink-0 place-items-center rounded-md",
              file ? "bg-emerald-100 text-emerald-700" : "bg-card text-muted-foreground shadow-sm",
            )}
          >
            {file && !image ? (
              <FileText className="size-5" aria-hidden />
            ) : (
              <Icon className="size-5" aria-hidden />
            )}
          </span>
        )}
        <span className="min-w-0 flex-1">
          {file ? (
            <>
              <span className="block truncate text-sm font-semibold text-navy">{file.name}</span>
              <span className="block text-xs text-muted-foreground">
                {sizeText(file.size)} · Click to choose another
              </span>
            </>
          ) : (
            <>
              <span className="block text-sm font-semibold text-navy">
                {image ? "Choose a picture" : "Choose a file"}
              </span>
              {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
            </>
          )}
        </span>
        {!file && (
          <span className="hidden shrink-0 rounded-md border border-border bg-card px-3 py-1.5 text-xs font-semibold shadow-sm sm:inline">
            Browse
          </span>
        )}
      </label>
      {file && !required && (
        <button
          type="button"
          aria-label="Remove the chosen file"
          className="absolute top-1/2 right-2 grid size-8 -translate-y-1/2 place-items-center rounded-md text-muted-foreground hover:bg-card hover:text-foreground"
          onClick={() => {
            if (input) {
              input.value = "";
              onFile?.(null, input);
            }
            setChosen(null);
          }}
        >
          <X className="size-4" aria-hidden />
        </button>
      )}
      <input
        ref={setRef}
        id={id}
        name={name}
        type="file"
        accept={accept}
        required={required}
        disabled={disabled}
        aria-describedby={describedBy}
        className="sr-only"
        onChange={(e) => {
          const f = e.currentTarget.files?.[0] ?? null;
          setChosen(f);
          onFile?.(f, e.currentTarget);
        }}
      />
    </div>
  );
}

/** A labelled FileInput for forms, like Field. */
export function FileField({
  label,
  name,
  help,
  className,
  ...props
}: { label: string; name: string; help?: string; className?: string } & Omit<
  Parameters<typeof FileInput>[0],
  "id" | "name" | "describedBy"
> & { id?: string }) {
  const id = props.id ?? `field-${name}`;
  return (
    <div className={cn("space-y-1.5", className)}>
      <Label htmlFor={id} className="text-sm font-semibold">
        {label}
      </Label>
      <FileInput {...props} id={id} name={name} describedBy={help ? `${id}-help` : undefined} />
      {help && (
        <p id={`${id}-help`} className="text-xs text-muted-foreground">
          {help}
        </p>
      )}
    </div>
  );
}
