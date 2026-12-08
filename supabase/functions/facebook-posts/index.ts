// The club's latest Facebook page posts for the home page.
//
// Public (no sign-in):
//   { action: "posts" }
//       Returns { posts: [{ id, message, picture, link, created }] }, at most 3.
//       Posts are fetched from Facebook at most every 10 minutes and kept in the
//       database; if Facebook fails, the last good posts are returned.
//
// Admins with the "club" module:
//   { action: "connect", appId, appSecret, userToken, page? }
//       Turns a short-lived user token from the Graph API Explorer into a Page
//       access token that doesn't expire, checks it can read the posts and saves
//       it. The app secret is only used for the exchange and is not stored.
//       `page` (name, username or id) picks the page when the user runs several.
//   { action: "refresh" }
//       Fetches the posts now.

import { createClient } from "npm:@supabase/supabase-js@2.49.8";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const GRAPH = "https://graph.facebook.com/v23.0";
const MAX_AGE_MS = 10 * 60 * 1000;
const COUNT = 3;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

type Feed = {
  page_id: string | null;
  page_token: string | null;
  posts: Post[];
  fetched_at: string | null;
};
type Post = { id: string; message: string; picture: string | null; link: string; created: string };

async function graph(path: string, params: Record<string, string>) {
  const url = new URL(`${GRAPH}/${path}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const res = await fetch(url);
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.error) {
    throw new Error(body.error?.message ?? `Facebook answered ${res.status}.`);
  }
  return body;
}

async function loadFeed(): Promise<Feed> {
  const { data, error } = await admin.rpc("facebook_feed_get");
  if (error) throw error;
  return data as Feed;
}

async function fetchPosts(pageId: string, token: string): Promise<Post[]> {
  const body = await graph(`${pageId}/posts`, {
    fields: "id,message,full_picture,permalink_url,created_time",
    limit: "10",
    access_token: token,
  });
  return (body.data ?? [])
    .filter((p: Record<string, string>) => p.message || p.full_picture)
    .slice(0, COUNT)
    .map((p: Record<string, string>) => ({
      id: p.id,
      message: (p.message ?? "").slice(0, 600),
      picture: p.full_picture ?? null,
      link: p.permalink_url ?? `https://www.facebook.com/${p.id}`,
      created: p.created_time,
    }));
}

async function refresh(feed: Feed, force: boolean) {
  if (!feed.page_id || !feed.page_token) return [];
  const fresh = feed.fetched_at && Date.now() - Date.parse(feed.fetched_at) < MAX_AGE_MS;
  if (fresh && !force) return feed.posts;
  try {
    const posts = await fetchPosts(feed.page_id, feed.page_token);
    await admin.rpc("facebook_feed_save", { p_posts: posts });
    return posts;
  } catch (e) {
    await admin.rpc("facebook_feed_save", { p_error: (e as Error).message });
    if (force) throw e;
    return feed.posts;
  }
}

async function connect(body: Record<string, unknown>) {
  const appId = String(body.appId ?? "").trim();
  const appSecret = String(body.appSecret ?? "").trim();
  const userToken = String(body.userToken ?? "").trim();
  const wanted = String(body.page ?? "")
    .trim()
    .toLowerCase();
  if (!appId || !appSecret || !userToken) {
    return json({ error: "Fill in the App ID, App secret and access token." }, 400);
  }
  try {
    const long = await graph("oauth/access_token", {
      grant_type: "fb_exchange_token",
      client_id: appId,
      client_secret: appSecret,
      fb_exchange_token: userToken,
    });
    const accounts = await graph("me/accounts", {
      fields: "id,name,username,access_token",
      limit: "100",
      access_token: long.access_token,
    });
    const pages: Record<string, string>[] = accounts.data ?? [];
    if (pages.length === 0) {
      return json(
        {
          error:
            "That token can't see any Facebook page. In the Graph API Explorer, add the pages_show_list and pages_read_engagement permissions and choose the club page when Facebook asks.",
        },
        400,
      );
    }
    const page = wanted
      ? pages.find(
          (p) =>
            p.id === wanted ||
            p.name?.toLowerCase() === wanted ||
            p.username?.toLowerCase() === wanted,
        )
      : pages.length === 1
        ? pages[0]
        : (pages.find((p) => p.username?.toLowerCase() === "nordic.capitals") ??
          pages.find((p) => p.name?.toLowerCase().includes("nordic capitals")));
    if (!page) {
      return json(
        {
          error: `Which page? The token can see: ${pages.map((p) => p.name).join(", ")}. Type its name in "Page".`,
        },
        400,
      );
    }
    const posts = await fetchPosts(page.id, page.access_token);
    const { error } = await admin.rpc("facebook_feed_save", {
      p_posts: posts,
      p_page_id: page.id,
      p_page_name: page.name,
      p_page_token: page.access_token,
      p_connect: true,
    });
    if (error) throw error;
    return json({ ok: true, page: page.name, posts: posts.length });
  } catch (e) {
    return json({ error: (e as Error).message }, 400);
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Use POST." }, 405);
  try {
    const body = await req.json().catch(() => ({}));
    if (body.action === "posts") {
      const posts = await refresh(await loadFeed(), false);
      return json({ posts });
    }

    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    const { data: caller, error: callerError } = await admin.auth.getUser(token);
    if (callerError || !caller.user) return json({ error: "Sign in again." }, 401);
    const { data: allowed } = await admin.rpc("user_can_access", {
      p_user: caller.user.id,
      p_module: "club",
    });
    if (allowed !== true) return json({ error: "You don't have permission." }, 403);

    if (body.action === "connect") return await connect(body);
    if (body.action === "refresh") {
      try {
        const posts = await refresh(await loadFeed(), true);
        return json({ ok: true, posts: posts.length });
      } catch (e) {
        return json({ error: (e as Error).message }, 400);
      }
    }
    return json({ error: "Unknown action." }, 400);
  } catch (e) {
    console.error(e);
    return json({ error: "Something went wrong." }, 500);
  }
});
