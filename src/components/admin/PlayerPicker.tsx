import { Check, Search, X } from "lucide-react";
import { useId, useMemo, useRef, useState } from "react";

import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

export type PickablePlayer = {
  id: string;
  first_name: string;
  last_name: string;
  email?: string | null;
  is_active?: boolean;
  reference_number?: number | string | null;
  phone?: string | null;
};

/**
 * Search-and-pick a player. Works inside a form: the chosen id is submitted
 * under `name` (empty when nobody is chosen). Type a name, email or part of
 * either to filter; click or press Enter to pick.
 */
export function PlayerPicker({
  label,
  name,
  players,
  defaultValue = "",
  onChange,
  help,
  noneLabel,
  placeholder = "Search by name or email",
  autoFocus,
}: {
  label: string;
  name: string;
  players: PickablePlayer[];
  defaultValue?: string;
  /** Called with the chosen id ("" when cleared) and the hidden input, e.g. to fill other fields. */
  onChange?: (id: string, input: HTMLInputElement) => void;
  help?: string;
  /** Offer a "nobody" choice with this label, e.g. "Not a player". */
  noneLabel?: string;
  placeholder?: string;
  autoFocus?: boolean;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(defaultValue);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);

  const chosen = players.find((p) => p.id === value) ?? null;
  const matches = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    const sorted = [...players].sort(
      (a, b) => a.first_name.localeCompare(b.first_name) || a.last_name.localeCompare(b.last_name),
    );
    if (words.length === 0) return sorted;
    return sorted.filter((p) => {
      const text =
        `${p.first_name} ${p.last_name} ${p.email ?? ""} ${p.reference_number ?? ""} ${(p.phone ?? "").replace(/\s/g, "")}`.toLowerCase();
      return words.every((w) => text.includes(w));
    });
  }, [players, query]);

  function pick(next: string) {
    setValue(next);
    setQuery("");
    setActive(0);
    if (input.current) {
      input.current.value = next;
      onChange?.(next, input.current);
    }
  }

  return (
    <div className="space-y-1.5">
      <Label htmlFor={`${id}-search`} className="text-sm font-semibold">
        {label}
      </Label>
      <input ref={input} type="hidden" name={name} value={value} />

      {chosen && (
        <div className="flex items-center justify-between gap-2 rounded-md border border-primary/40 bg-primary/5 px-3 py-2">
          <span className="min-w-0">
            <span className="block truncate font-semibold text-navy">
              {chosen.first_name} {chosen.last_name}
            </span>
            {chosen.email && (
              <span className="block truncate text-xs text-muted-foreground">{chosen.email}</span>
            )}
          </span>
          <button
            type="button"
            onClick={() => pick("")}
            className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-semibold text-muted-foreground hover:bg-secondary hover:text-navy"
          >
            <X className="size-3.5" aria-hidden /> {noneLabel ? "Clear" : "Change"}
          </button>
        </div>
      )}

      {!chosen && (
        <>
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <input
              id={`${id}-search`}
              type="search"
              autoComplete="off"
              placeholder={placeholder}
              autoFocus={autoFocus}
              className="field-control h-10 pl-9"
              value={query}
              role="combobox"
              aria-expanded
              aria-controls={`${id}-list`}
              aria-activedescendant={matches[active] ? `${id}-opt-${active}` : undefined}
              onChange={(e) => {
                setQuery(e.target.value);
                setActive(0);
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setActive((i) => Math.min(i + 1, matches.length - 1));
                } else if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setActive((i) => Math.max(i - 1, 0));
                } else if (e.key === "Enter") {
                  e.preventDefault();
                  if (matches[active]) pick(matches[active].id);
                }
              }}
            />
          </div>
          <ul
            id={`${id}-list`}
            role="listbox"
            aria-label={label}
            className="max-h-52 overflow-y-auto rounded-md border border-border bg-card p-1"
          >
            {matches.length === 0 ? (
              <li className="px-3 py-2 text-sm text-muted-foreground">No player matches.</li>
            ) : (
              matches.map((p, i) => (
                <li
                  key={p.id}
                  id={`${id}-opt-${i}`}
                  role="option"
                  aria-selected={i === active}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => pick(p.id)}
                  onMouseEnter={() => setActive(i)}
                  className={cn(
                    "flex cursor-pointer items-center justify-between gap-2 rounded px-3 py-1.5 text-sm",
                    i === active && "bg-secondary",
                  )}
                >
                  <span className="min-w-0 truncate">
                    <span className="font-medium text-navy">
                      {p.first_name} {p.last_name}
                    </span>
                    {p.email && <span className="text-muted-foreground"> · {p.email}</span>}
                    {p.is_active === false && (
                      <span className="text-muted-foreground"> (inactive)</span>
                    )}
                  </span>
                  {p.id === value && <Check className="size-4 text-primary" aria-hidden />}
                </li>
              ))
            )}
          </ul>
          {noneLabel && defaultValue && (
            <p className="text-xs text-muted-foreground">Nobody chosen: saves as “{noneLabel}”.</p>
          )}
        </>
      )}
      {help && <p className="text-xs text-muted-foreground">{help}</p>}
    </div>
  );
}
