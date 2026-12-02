import { useEffect, useMemo, useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";

/** Tracks which rows are ticked. Rows that disappear from the list are dropped. */
export function useSelection(ids: string[]) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const key = ids.join(",");

  useEffect(() => {
    setSelected((prev) => {
      const next = new Set([...prev].filter((id) => ids.includes(id)));
      return next.size === prev.size ? prev : next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return useMemo(
    () => ({
      selected,
      count: selected.size,
      ids: [...selected],
      has: (id: string) => selected.has(id),
      allSelected: ids.length > 0 && ids.every((id) => selected.has(id)),
      someSelected: selected.size > 0 && !ids.every((id) => selected.has(id)),
      toggle: (id: string) =>
        setSelected((prev) => {
          const next = new Set(prev);
          if (next.has(id)) next.delete(id);
          else next.add(id);
          return next;
        }),
      toggleAll: () =>
        setSelected((prev) =>
          ids.length > 0 && ids.every((id) => prev.has(id)) ? new Set() : new Set(ids),
        ),
      clear: () => setSelected(new Set()),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [selected, key],
  );
}

export type Selection = ReturnType<typeof useSelection>;

/** Tick box for one row. */
export function SelectBox({
  selection,
  id,
  label,
}: {
  selection: Selection;
  id: string;
  label: string;
}) {
  return (
    <input
      type="checkbox"
      className="size-4 cursor-pointer accent-[var(--navy)]"
      checked={selection.has(id)}
      onChange={() => selection.toggle(id)}
      aria-label={`Select ${label}`}
    />
  );
}

/** "Select all" tick box; shows a dash when only some rows are ticked. */
export function SelectAllBox({ selection, label }: { selection: Selection; label: string }) {
  return (
    <input
      type="checkbox"
      className="size-4 cursor-pointer accent-[var(--navy)]"
      checked={selection.allSelected}
      ref={(el) => {
        if (el) el.indeterminate = selection.someSelected;
      }}
      onChange={selection.toggleAll}
      aria-label={label}
    />
  );
}

/** Bar with the actions for the ticked rows. Stays in view while scrolling. */
export function BulkBar({
  selection,
  noun,
  children,
}: {
  selection: Selection;
  noun: [singular: string, plural: string];
  children: ReactNode;
}) {
  if (selection.count === 0) return null;
  return (
    <div
      role="region"
      aria-label="Actions for selected"
      className="sticky top-2 z-20 mt-4 flex flex-wrap items-center gap-2 rounded-md bg-navy px-4 py-2.5 text-white shadow-lg"
    >
      <p className="mr-2 font-semibold">
        {selection.count} {selection.count === 1 ? noun[0] : noun[1]} selected
      </p>
      {children}
      <Button
        size="sm"
        variant="ghost"
        className="ml-auto text-white hover:bg-white/10 hover:text-white"
        onClick={selection.clear}
      >
        Clear
      </Button>
    </div>
  );
}

/** Runs an action for each id one after another and counts what worked. */
export async function runForEach(
  ids: string[],
  action: (id: string) => Promise<string | null>,
): Promise<{ done: number; problems: string[] }> {
  let done = 0;
  const problems: string[] = [];
  for (const id of ids) {
    try {
      const problem = await action(id);
      if (problem) problems.push(problem);
      else done++;
    } catch (e) {
      problems.push(e instanceof Error ? e.message : "Something went wrong.");
    }
  }
  return { done, problems };
}
