import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { formatReference } from "@/lib/admin";
import { copyText } from "@/lib/utils";

/** The player's payment reference on its own line, with a button that copies only the number. */
export function ReferenceLine({ reference }: { reference: string | null }) {
  const [copied, setCopied] = useState(false);
  if (!reference) return null;
  const shown = formatReference(reference);
  const raw = reference.replace(/\s/g, "");

  async function copy() {
    if (await copyText(raw)) {
      setCopied(true);
      toast.success("Reference copied");
      setTimeout(() => setCopied(false), 2000);
    } else toast.error("Couldn't copy. Select the number and copy it.");
  }

  return (
    <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-white/70">
      Reference
      <span className="font-semibold tracking-wide text-white tabular-nums select-all">
        {shown}
      </span>
      <button
        type="button"
        onClick={copy}
        aria-label="Copy reference number"
        className="inline-flex items-center gap-1 rounded-md bg-white/10 px-2 py-1 text-xs font-semibold text-white ring-1 ring-white/20 transition-colors hover:bg-white/20"
      >
        {copied ? (
          <Check className="size-3.5" aria-hidden />
        ) : (
          <Copy className="size-3.5" aria-hidden />
        )}
        {copied ? "Copied" : "Copy"}
      </button>
    </p>
  );
}
