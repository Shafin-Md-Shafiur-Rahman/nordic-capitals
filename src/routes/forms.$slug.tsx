import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";

import { FormView } from "@/components/forms/FormView";
import { plainText } from "@/components/site/StoryText";
import { textLink } from "@/components/site/styles";
import { openFormQuery } from "@/lib/forms";
import { siteMediaUrl } from "@/lib/site-content";

// A registration form built in Admin > Forms. Rendered in the browser: forms
// are added after the static site is built.
export const Route = createFileRoute("/forms/$slug")({
  ssr: false,
  loader: ({ context, params }) => context.queryClient.ensureQueryData(openFormQuery(params.slug)),
  head: ({ loaderData }) => {
    const title = loaderData ? `${loaderData.title} — Nordic Capitals` : "Form — Nordic Capitals";
    const image = siteMediaUrl(loaderData?.banner_path);
    return {
      meta: [
        { title },
        ...(loaderData
          ? [
              { property: "og:title", content: loaderData.title },
              ...(loaderData.subtitle
                ? [
                    { name: "description", content: plainText(loaderData.subtitle) },
                    { property: "og:description", content: plainText(loaderData.subtitle) },
                  ]
                : []),
              ...(image ? [{ property: "og:image", content: image }] : []),
            ]
          : []),
      ],
    };
  },
  component: PublicFormPage,
  pendingComponent: () => (
    <p className="mx-auto max-w-3xl px-4 py-24 text-muted-foreground" role="status">
      Loading…
    </p>
  ),
});

function PublicFormPage() {
  const { slug } = Route.useParams();
  const { data: form } = useQuery(openFormQuery(slug));

  if (!form)
    return (
      <div className="mx-auto max-w-3xl px-4 py-24">
        <h1 className="text-5xl text-navy">This form isn't open</h1>
        <p className="mt-4 text-lg text-muted-foreground">
          It may have closed or the link may be wrong.{" "}
          <Link to="/contact" className={textLink}>
            Contact the club
          </Link>
        </p>
      </div>
    );

  return (
    <div className="mx-auto w-[calc(100%-2rem)] max-w-3xl py-10 sm:py-14">
      <FormView form={form} />
    </div>
  );
}
