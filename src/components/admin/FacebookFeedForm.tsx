import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Field, FormError, SectionTitle } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { callFunction, describeError, unwrap } from "@/lib/admin";

type Status = {
  connected: boolean;
  page_name: string | null;
  connected_at: string | null;
  fetched_at: string | null;
  last_error: string | null;
  post_count: number;
};

const when = (iso: string | null) =>
  iso
    ? new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" }).format(
        new Date(iso),
      )
    : "never";

/** Connects the club's Facebook page so the home page shows its 3 latest posts. */
export function FacebookFeedForm() {
  const queryClient = useQueryClient();
  const { data: status } = useQuery({
    queryKey: ["facebook-status"],
    queryFn: async () => unwrap(await supabase.rpc("facebook_feed_status")) as unknown as Status,
  });
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);

  async function reload() {
    await queryClient.invalidateQueries({ queryKey: ["facebook-status"] });
    await queryClient.invalidateQueries({ queryKey: ["facebook-posts"] });
  }

  async function handleConnect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError(null);
    try {
      const result = await callFunction<{ page: string; posts: number }>("facebook-posts", {
        action: "connect",
        appId: form.get("app_id"),
        appSecret: form.get("app_secret"),
        userToken: form.get("user_token"),
        page: form.get("page"),
      });
      toast.success(`Connected to ${result.page}: ${result.posts} posts found`);
      setShowForm(false);
      await reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setPending(false);
    }
  }

  async function act(action: "refresh" | "disconnect") {
    setPending(true);
    try {
      if (action === "refresh") {
        await callFunction("facebook-posts", { action: "refresh" });
        toast.success("Posts updated");
      } else {
        const { error } = await supabase.rpc("facebook_feed_disconnect");
        if (error) throw new Error(describeError(error));
        toast.success("Facebook disconnected");
      }
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setPending(false);
      await reload();
    }
  }

  return (
    <section>
      <SectionTitle>Facebook posts on the home page</SectionTitle>
      {status?.connected ? (
        <div className="rounded-lg border border-border bg-card p-4 text-sm">
          <p>
            Connected to <strong className="text-navy">{status.page_name}</strong>. The home page
            shows its {status.post_count} latest posts, checked every 10 minutes. Last checked{" "}
            {when(status.fetched_at)}.
          </p>
          {status.last_error && (
            <p className="mt-2 text-destructive">
              Facebook's last answer: {status.last_error} Connect again if this keeps happening.
            </p>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" disabled={pending} onClick={() => act("refresh")}>
              Update now
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setShowForm((v) => !v)}>
              Connect again
            </Button>
            <Button size="sm" variant="ghost" disabled={pending} onClick={() => act("disconnect")}>
              Disconnect
            </Button>
          </div>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          Not connected. Once connected, the home page shows the page's 3 latest posts in a row.
        </p>
      )}

      {(!status?.connected || showForm) && (
        <form
          onSubmit={handleConnect}
          className="mt-4 space-y-4 rounded-lg border border-border bg-card p-4"
        >
          <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
            <li>
              Go to developers.facebook.com, sign in as an admin of the club page and choose{" "}
              <strong>My Apps → Create app</strong> (any name, type “Other” / “Business”).
            </li>
            <li>
              In the app, open <strong>App settings → Basic</strong> and copy the App ID and App
              secret below.
            </li>
            <li>
              Open <strong>Tools → Graph API Explorer</strong>, pick your app, add the permissions{" "}
              <code>pages_show_list</code> and <code>pages_read_engagement</code>, press{" "}
              <strong>Generate Access Token</strong>, allow the club page, then copy the token
              below.
            </li>
          </ol>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="App ID" name="app_id" required autoComplete="off" />
            <Field
              label="App secret"
              name="app_secret"
              type="password"
              required
              autoComplete="off"
              help="Only used once to make a token that doesn't expire. Not saved."
            />
          </div>
          <Field
            label="Access token (from the Graph API Explorer)"
            name="user_token"
            type="password"
            required
            autoComplete="off"
          />
          <Field
            label="Page"
            name="page"
            autoComplete="off"
            help="Leave empty unless you run several Facebook pages: then type the club page's name."
          />
          <FormError message={error} />
          <Button type="submit" disabled={pending}>
            {pending ? "Connecting…" : "Connect Facebook"}
          </Button>
        </form>
      )}
    </section>
  );
}
