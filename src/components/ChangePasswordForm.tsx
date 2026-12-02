import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";

const MIN_PASSWORD_LENGTH = 12;

/** Lets a signed-in user set a new password (also used after an invite link). */
export function ChangePasswordForm({ email }: { email: string }) {
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (password !== confirmation) {
      setError("The passwords don't match.");
      return;
    }

    setError(null);
    setPending(true);
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setPending(false);

    if (updateError) {
      setError(updateError.message);
      return;
    }
    setPassword("");
    setConfirmation("");
    toast.success("Password changed");
  }

  return (
    <div className="max-w-md">
      <h2 className="text-2xl">Change password</h2>
      <form method="post" className="mt-4 space-y-5" onSubmit={handleSubmit}>
        <input type="hidden" autoComplete="username" value={email} readOnly />
        <div className="space-y-2">
          <Label htmlFor="new-password">New password</Label>
          <Input
            id="new-password"
            type="password"
            autoComplete="new-password"
            minLength={MIN_PASSWORD_LENGTH}
            required
            aria-describedby="password-help"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="h-11"
          />
          <p id="password-help" className="text-sm text-muted-foreground">
            Use at least {MIN_PASSWORD_LENGTH} characters.
          </p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="confirm-password">Confirm new password</Label>
          <Input
            id="confirm-password"
            type="password"
            autoComplete="new-password"
            required
            value={confirmation}
            onChange={(event) => setConfirmation(event.target.value)}
            className="h-11"
          />
        </div>

        {error && (
          <p role="alert" className="rounded-md border border-destructive p-3 text-sm">
            {error}
          </p>
        )}

        <Button type="submit" disabled={pending} className="h-11 font-semibold">
          {pending ? "Changing password…" : "Change password"}
        </Button>
      </form>
    </div>
  );
}
