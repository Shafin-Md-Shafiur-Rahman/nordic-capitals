import { Bold, Heading2, Italic, List, Underline } from "lucide-react";
import type { RefObject } from "react";

import { cn } from "@/lib/utils";

type Action = "bold" | "italic" | "underline" | "heading" | "list";

const marks: Record<"bold" | "italic" | "underline", string> = {
  bold: "**",
  italic: "*",
  underline: "__",
};

const buttons: { action: Action; label: string; icon: typeof Bold }[] = [
  { action: "bold", label: "Bold", icon: Bold },
  { action: "italic", label: "Italic", icon: Italic },
  { action: "underline", label: "Underline", icon: Underline },
  { action: "heading", label: "Heading", icon: Heading2 },
  { action: "list", label: "Bullet list", icon: List },
];

/**
 * Buttons that add formatting marks to a textarea: **bold**, *italic*,
 * __underline__, "## " headings and "- " lists. StoryText / InlineText show them.
 */
export function FormatToolbar({
  target,
  onChange,
  blocks = false,
}: {
  target: RefObject<HTMLTextAreaElement | null>;
  onChange: (value: string) => void;
  /** Also offer heading and list (for longer text). */
  blocks?: boolean;
}) {
  function apply(action: Action) {
    const el = target.current;
    if (!el) return;
    const { value, selectionStart: start, selectionEnd: end } = el;
    let next: string;
    let selStart: number;
    let selEnd: number;

    if (action === "heading" || action === "list") {
      // Prefix every selected line.
      const lineStart = value.lastIndexOf("\n", start - 1) + 1;
      const prefix = action === "heading" ? "## " : "- ";
      const lines = value.slice(lineStart, end).split("\n");
      const allHave = lines.every((l) => l.startsWith(prefix));
      const changed = lines
        .map((l) => (allHave ? l.slice(prefix.length) : l.startsWith(prefix) ? l : prefix + l))
        .join("\n");
      next = value.slice(0, lineStart) + changed + value.slice(end);
      selStart = lineStart;
      selEnd = lineStart + changed.length;
    } else {
      const mark = marks[action];
      const selected = value.slice(start, end) || "text";
      const wrapped =
        selected.startsWith(mark) && selected.endsWith(mark) && selected.length > mark.length * 2;
      const inner = wrapped ? selected.slice(mark.length, -mark.length) : selected;
      const replacement = wrapped ? inner : `${mark}${inner}${mark}`;
      next = value.slice(0, start) + replacement + value.slice(end);
      selStart = start + (wrapped ? 0 : mark.length);
      selEnd = selStart + inner.length;
    }

    if (el.maxLength > 0 && next.length > el.maxLength) return;
    onChange(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(selStart, selEnd);
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-0.5 rounded-t-md border border-b-0 border-input bg-secondary/60 px-1 py-0.5">
      {buttons
        .filter((b) => blocks || (b.action !== "heading" && b.action !== "list"))
        .map(({ action, label, icon: Icon }) => (
          <button
            key={action}
            type="button"
            title={label}
            aria-label={label}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => apply(action)}
            className={cn(
              "grid size-8 place-items-center rounded text-muted-foreground transition hover:bg-card hover:text-foreground",
            )}
          >
            <Icon className="size-4" />
          </button>
        ))}
      <span className="ml-auto pr-2 text-[11px] text-muted-foreground">Enter = new line</span>
    </div>
  );
}
