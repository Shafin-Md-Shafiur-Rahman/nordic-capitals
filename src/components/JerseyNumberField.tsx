import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { useEffect, useState } from "react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";

export type JerseyStatus = { taken: boolean; owner: string | null; mine?: boolean };

/** Whether an active club player already wears this number (`mine` when it is the caller). */
export async function checkJerseyNumber(value: number): Promise<JerseyStatus | null> {
  const { data, error } = await supabase.rpc("jersey_number_status", { p_number: value });
  if (error) return null;
  return data as unknown as JerseyStatus;
}

/** "07" -> 7; empty -> null; anything else -> NaN. */
export function parseJersey(raw: string): number | null {
  const v = raw.trim();
  if (!v) return null;
  return /^\d{1,3}$/.test(v) ? Number(v) : Number.NaN;
}

/**
 * A jersey number input that checks, as you type, whether the number is free.
 * Visitors only learn that it's taken; signed-in players also see who has it.
 */
export function JerseyNumberField({
  id,
  name = "jersey_number",
  label = "Jersey number",
  defaultValue,
  className,
}: {
  id: string;
  name?: string;
  label?: string;
  defaultValue?: number | null;
  className?: string;
}) {
  const [value, setValue] = useState(defaultValue != null ? String(defaultValue) : "");
  const [state, setState] = useState<
    | { kind: "idle" }
    | { kind: "checking" }
    | { kind: "bad" }
    | { kind: "done"; status: JerseyStatus }
  >({ kind: "idle" });

  useEffect(() => {
    const n = parseJersey(value);
    if (n === null) return setState({ kind: "idle" });
    if (Number.isNaN(n)) return setState({ kind: "bad" });
    if (defaultValue != null && n === defaultValue) return setState({ kind: "idle" });
    setState({ kind: "checking" });
    let live = true;
    const timer = setTimeout(async () => {
      const status = await checkJerseyNumber(n);
      if (live) setState(status ? { kind: "done", status } : { kind: "idle" });
    }, 350);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [value, defaultValue]);

  const taken = state.kind === "done" && state.status.taken;
  const free = state.kind === "done" && !state.status.taken;
  return (
    <div className={cn("space-y-1.5", className)}>
      <Label htmlFor={id} className="text-sm font-semibold">
        {label}
      </Label>
      <Input
        id={id}
        name={name}
        inputMode="numeric"
        maxLength={3}
        placeholder="Optional, 0 to 999"
        value={value}
        onChange={(e) => setValue(e.target.value.replace(/[^\d]/g, ""))}
        aria-invalid={taken || state.kind === "bad" || undefined}
        aria-describedby={`${id}-status`}
        className={cn(taken && "border-destructive", free && "border-emerald-500")}
      />
      <p id={`${id}-status`} aria-live="polite" className="min-h-5 text-xs">
        {state.kind === "checking" && (
          <span className="inline-flex items-center gap-1 text-muted-foreground">
            <Loader2 className="size-3.5 animate-spin" aria-hidden /> Checking…
          </span>
        )}
        {state.kind === "bad" && (
          <span className="text-destructive">Use a number from 0 to 999.</span>
        )}
        {free && (
          <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
            <CheckCircle2 className="size-3.5" aria-hidden /> Number {value} is free
          </span>
        )}
        {taken && state.kind === "done" && (
          <span className="inline-flex items-center gap-1 font-medium text-destructive">
            <XCircle className="size-3.5" aria-hidden />
            {state.status.mine
              ? `Number ${value} is already your number.`
              : state.status.owner
                ? `Number ${value} is already worn by ${state.status.owner}. Choose another.`
                : `Number ${value} is already taken. Choose another.`}
          </span>
        )}
        {state.kind === "idle" && (
          <span className="text-muted-foreground">We'll check it isn't taken.</span>
        )}
      </p>
    </div>
  );
}
