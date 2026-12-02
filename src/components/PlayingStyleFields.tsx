import { Label } from "@/components/ui/label";
import {
  battingStyles,
  bowlingStyles,
  composePlayingStyle,
  parsePlayingStyle,
} from "@/lib/players";

const OTHER = "other:";

/**
 * Batting and bowling style as two lists. Saved together as one text, e.g.
 * "Right-hand bat, right-arm fast". Read the value back with readPlayingStyle().
 */
export function PlayingStyleFields({
  defaultValue,
  idPrefix,
  requireBatting = false,
  selectClassName = "h-10",
}: {
  defaultValue?: string | null;
  idPrefix: string;
  requireBatting?: boolean;
  selectClassName?: string;
}) {
  const parsed = parsePlayingStyle(defaultValue);
  return (
    <>
      <div className="space-y-1.5">
        <Label htmlFor={`${idPrefix}-batting`} className="text-sm font-semibold">
          Batting style
          {requireBatting && <span className="text-ball"> *</span>}
        </Label>
        <select
          id={`${idPrefix}-batting`}
          name="batting_style"
          required={requireBatting}
          defaultValue={parsed.other ? `${OTHER}${parsed.other}` : parsed.batting}
          className={`field-control ${selectClassName}`}
        >
          <option value="">Choose…</option>
          {battingStyles.map((style) => (
            <option key={style} value={style}>
              {style}
            </option>
          ))}
          {parsed.other && <option value={`${OTHER}${parsed.other}`}>Keep “{parsed.other}”</option>}
        </select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`${idPrefix}-bowling`} className="text-sm font-semibold">
          Bowling style
        </Label>
        <select
          id={`${idPrefix}-bowling`}
          name="bowling_style"
          defaultValue={parsed.bowling}
          className={`field-control ${selectClassName}`}
        >
          <option value="">Doesn't bowl</option>
          {bowlingStyles.map((style) => (
            <option key={style} value={style}>
              {style}
            </option>
          ))}
        </select>
      </div>
    </>
  );
}

/** The playing style text from the two lists, or null when neither is chosen. */
export function readPlayingStyle(form: FormData) {
  const batting = String(form.get("batting_style") ?? "");
  const bowling = String(form.get("bowling_style") ?? "");
  if (batting.startsWith(OTHER)) return batting.slice(OTHER.length) || null;
  return composePlayingStyle(batting || null, bowling || null);
}
