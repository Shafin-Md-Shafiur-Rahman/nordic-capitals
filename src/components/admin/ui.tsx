import { useRouteContext } from "@tanstack/react-router";
import { useState, type ComponentProps, type FormEvent, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { canUse, isSuperAdmin, moduleLabels, type Module } from "@/lib/account";
import { cn } from "@/lib/utils";

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-6">
      <div className="min-w-0">
        <h1 className="text-3xl text-navy">{title}</h1>
        {description && (
          <p className="mt-1.5 max-w-2xl text-[0.9375rem] text-muted-foreground">{description}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function SectionTitle({ children, actions }: { children: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mt-10 mb-4 flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-lg font-semibold tracking-tight text-navy">{children}</h2>
      {actions}
    </div>
  );
}

export function Stat({
  label,
  value,
  hint,
  tone = "default",
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  tone?: "default" | "good" | "bad";
}) {
  return (
    <div className="relative overflow-hidden rounded-xl border border-border bg-card shadow-card p-5 shadow-card">
      <span
        aria-hidden
        className={cn(
          "absolute inset-x-0 top-0 h-1",
          tone === "good" ? "bg-emerald-500" : tone === "bad" ? "bg-ball" : "bg-sky",
        )}
      />
      <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{label}</p>
      <p
        className={cn(
          "mt-2 font-display text-3xl leading-none tabular-nums text-navy",
          tone === "good" && "text-emerald-700",
          tone === "bad" && "text-ball",
        )}
      >
        {value}
      </p>
      {hint && <p className="mt-2 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function Field({
  label,
  name,
  help,
  className,
  ...inputProps
}: { label: string; name: string; help?: string } & ComponentProps<"input">) {
  const id = inputProps.id ?? `field-${name}`;
  return (
    <div className={cn("space-y-1.5", className)}>
      <Label htmlFor={id} className="text-sm font-semibold">
        {label}
      </Label>
      <Input
        id={id}
        name={name}
        aria-describedby={help ? `${id}-help` : undefined}
        {...inputProps}
      />
      {help && (
        <p id={`${id}-help`} className="text-xs text-muted-foreground">
          {help}
        </p>
      )}
    </div>
  );
}

export function SelectField({
  label,
  name,
  children,
  className,
  help,
  ...selectProps
}: { label: string; name: string; children: ReactNode; help?: string } & ComponentProps<"select">) {
  const id = selectProps.id ?? `field-${name}`;
  return (
    <div className={cn("space-y-1.5", className)}>
      <Label htmlFor={id} className="text-sm font-semibold">
        {label}
      </Label>
      <select
        id={id}
        name={name}
        className="field-control h-10"
        aria-describedby={help ? `${id}-help` : undefined}
        {...selectProps}
      >
        {children}
      </select>
      {help && (
        <p id={`${id}-help`} className="text-xs text-muted-foreground">
          {help}
        </p>
      )}
    </div>
  );
}

export function TextAreaField({
  label,
  name,
  className,
  ...props
}: { label: string; name: string } & ComponentProps<"textarea">) {
  const id = props.id ?? `field-${name}`;
  return (
    <div className={cn("space-y-1.5", className)}>
      <Label htmlFor={id} className="text-sm font-semibold">
        {label}
      </Label>
      <textarea id={id} name={name} className="field-control min-h-24 py-2.5" {...props} />
    </div>
  );
}

export function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p
      role="alert"
      className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-800"
    >
      {message}
    </p>
  );
}

/**
 * A button that opens a dialog with a form. onSubmit gets the form data and
 * returns an error message, or null to close the dialog.
 */
export function FormDialog({
  trigger,
  title,
  description,
  submitLabel,
  onSubmit,
  children,
  wide,
}: {
  trigger: ReactNode;
  title: string;
  description?: string;
  submitLabel: string;
  onSubmit: (data: FormData) => Promise<string | null>;
  children: ReactNode;
  wide?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      const message = await onSubmit(new FormData(event.currentTarget));
      if (message) setError(message);
      else setOpen(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setError(null);
      }}
    >
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className={cn("max-h-[90vh] overflow-y-auto", wide && "sm:max-w-2xl")}>
        <DialogHeader>
          <DialogTitle className="font-display text-xl text-navy">{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <form className="space-y-4" onSubmit={handleSubmit} noValidate={false}>
          {children}
          <FormError message={error} />
          <DialogFooter className="gap-2">
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Saving…" : submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function Loading({ label = "Loading…" }: { label?: string }) {
  return (
    <p className="flex items-center gap-3 py-8 text-muted-foreground" role="status">
      <span
        aria-hidden
        className="size-4 animate-spin rounded-full border-2 border-sky border-t-primary"
      />
      {label}
    </p>
  );
}

export function LoadError({ error }: { error: unknown }) {
  return (
    <p
      role="alert"
      className="my-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"
    >
      Couldn't load this: {error instanceof Error ? error.message : "unknown error"}
    </p>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-xl border border-dashed border-input bg-card/60 px-6 py-10 text-center text-muted-foreground">
      {children}
    </p>
  );
}

/** Table wrapper that scrolls sideways on small screens instead of the page. */
export function DataTable({ caption, children }: { caption: string; children: ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-border bg-card shadow-card">
      <table className="w-full border-collapse text-left text-sm">
        <caption className="sr-only">{caption}</caption>
        {children}
      </table>
    </div>
  );
}

export const th =
  "border-b border-border bg-muted/70 px-4 py-3 text-xs font-semibold tracking-wide text-muted-foreground uppercase";
export const td =
  "border-b border-border/70 px-4 py-3 align-middle transition-colors group-hover:bg-muted/40 [tr:last-child>&]:border-b-0";
export const tdNum = cn(td, "text-right tabular-nums whitespace-nowrap");

/** Shows children only to active super admins (the database enforces this too). */
export function SuperAdminOnly({ children }: { children: ReactNode }) {
  const { account } = useRouteContext({ from: "/admin" });
  if (!isSuperAdmin(account)) {
    return (
      <div className="max-w-md">
        <h1 className="text-4xl">Super admins only</h1>
        <p className="mt-2 text-muted-foreground">
          Ask a super admin if you need something changed here.
        </p>
      </div>
    );
  }
  return <>{children}</>;
}

/** Shows children only when the account may use the module (the database enforces this too). */
export function ModuleOnly({ module, children }: { module: Module; children: ReactNode }) {
  const { account } = useRouteContext({ from: "/admin" });
  if (!canUse(account, module)) {
    return (
      <div className="max-w-md">
        <h1 className="text-4xl">No access</h1>
        <p className="mt-2 text-muted-foreground">
          {moduleLabels[module]} is switched off for your role. Ask a super admin if you need it.
        </p>
      </div>
    );
  }
  return <>{children}</>;
}

/** A small coloured label, e.g. a status. */
export function Badge({
  tone = "neutral",
  children,
}: {
  tone?: "neutral" | "good" | "warn" | "bad";
  children: ReactNode;
}) {
  const tones = {
    neutral: "bg-muted text-muted-foreground ring-border",
    good: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    warn: "bg-amber-50 text-amber-800 ring-amber-200",
    bad: "bg-red-50 text-red-700 ring-red-200",
  } as const;
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ring-1 ring-inset",
        tones[tone],
      )}
    >
      {children}
    </span>
  );
}
