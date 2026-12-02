import { Check, Copy, Mail } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { callFunction } from "@/lib/admin";
import { copyText } from "@/lib/utils";

/** Shows a one-time sign-in link to copy and send privately. */
export function InviteLink({
  email,
  url,
  onClose,
  playerId,
}: {
  email: string;
  url: string;
  onClose: () => void;
  /** When set, the link can also be emailed to the player from here. */
  playerId?: string;
}) {
  const [copied, setCopied] = useState(false);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  return (
    <div role="status" className="mt-6 rounded-lg border border-primary/30 bg-secondary p-4">
      <p className="font-semibold">Send this link to {email}</p>
      <p className="mt-1 text-sm text-muted-foreground">
        It signs them in once, so send it privately (WhatsApp or email) and don't share it anywhere
        else. It works for 24 hours.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <input
          readOnly
          value={url}
          aria-label="Invite link"
          onFocus={(e) => e.currentTarget.select()}
          className="h-9 min-w-0 flex-1 rounded-md border border-input bg-background px-3 text-sm"
        />
        <Button
          onClick={async () => {
            if (await copyText(url)) setCopied(true);
            else toast.error("Couldn't copy. Select the link and copy it by hand.");
          }}
        >
          {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
          {copied ? "Copied" : "Copy link"}
        </Button>
        {playerId && (
          <Button
            variant="secondary"
            disabled={sending || sent}
            onClick={async () => {
              setSending(true);
              try {
                await callFunction("send-email", {
                  action: "sign_in_link",
                  playerId,
                  link: url,
                  delaySeconds: 0,
                });
                setSent(true);
                toast.success(`Sign-in link emailed to ${email}`);
              } catch (e) {
                toast.error(e instanceof Error ? e.message : "The email wasn't sent.");
              } finally {
                setSending(false);
              }
            }}
          >
            <Mail aria-hidden /> {sent ? "Emailed" : sending ? "Sending…" : "Email it to them"}
          </Button>
        )}
        <Button variant="secondary" onClick={onClose}>
          Done
        </Button>
      </div>
    </div>
  );
}
