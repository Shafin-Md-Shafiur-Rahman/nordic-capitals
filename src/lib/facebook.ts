import { queryOptions } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";

export type FacebookPost = {
  id: string;
  message: string;
  picture: string | null;
  link: string;
  created: string;
};

/** The page's 3 latest posts; empty when Facebook isn't connected. */
export const facebookPostsQuery = queryOptions({
  queryKey: ["facebook-posts"],
  staleTime: 5 * 60 * 1000,
  queryFn: async (): Promise<FacebookPost[]> => {
    const { data, error } = await supabase.functions.invoke("facebook-posts", {
      body: { action: "posts" },
    });
    if (error) return [];
    return (data as { posts?: FacebookPost[] }).posts ?? [];
  },
});
