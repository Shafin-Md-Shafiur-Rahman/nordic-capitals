import { createClient } from "@supabase/supabase-js";
import type { Database } from "./types";

const SUPABASE_URL = "https://ypzbrtutofcjfzwzosoi.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_IzOvjcMC5JF8kNqOg55XeQ_vIA11H4n";

/** The browser's localStorage, or undefined (session kept in memory) when it's blocked or on the server. */
function browserStorage(): Storage | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    const storage = window.localStorage;
    storage.getItem("__storage_probe__");
    return storage;
  } catch {
    return undefined;
  }
}

// Import the supabase client like this:
// import { supabase } from "@/integrations/supabase/client";
export const supabase = createClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    storage: browserStorage(),
    persistSession: true,
    autoRefreshToken: true,
  },
});
