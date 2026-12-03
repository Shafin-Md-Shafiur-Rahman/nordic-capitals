import { useEffect, useState } from "react";

import { supabase } from "@/integrations/supabase/client";

/**
 * Whether someone is signed in on this browser. Always false on the server and
 * on first render (the session lives in the browser), then follows sign-in changes.
 */
export function useSignedIn() {
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => setSignedIn(!!data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, session) => setSignedIn(!!session));
    return () => data.subscription.unsubscribe();
  }, []);
  return signedIn;
}
