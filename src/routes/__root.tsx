import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useRouterState,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { Header } from "../components/site/Header";
import { Footer } from "../components/site/Footer";
import { Toaster } from "../components/ui/sonner";
import { clubProfileQuery } from "../lib/club-profile";
import { registerServiceWorker } from "../lib/push";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-5xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

const base = import.meta.env.BASE_URL;

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  // Club name, logo, favicon and banner from the admin "Club" page.
  // clubProfileQuery never throws, so the site still renders if Supabase is down.
  loader: ({ context }) => context.queryClient.fetchQuery(clubProfileQuery),
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Nordic Capitals Cricket Club — Finland" },
      {
        name: "description",
        content:
          "Nordic Capitals Cricket Club, Finland — teams, fixtures, news and player sign in.",
      },
      { name: "author", content: "Nordic Capitals" },
      { property: "og:title", content: "Nordic Capitals Cricket Club — Finland" },
      {
        property: "og:description",
        content:
          "Nordic Capitals Cricket Club, Finland — teams, fixtures, news and player sign in.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:site_name", content: "Nordic Capitals" },
      { property: "og:image", content: "https://nordiccapitals.fi/icon-512.png" },
      { name: "theme-color", content: "#011555" },
      // Installed as an app (Add to Home Screen): full screen, club name and icon.
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-title", content: "Nordic Capitals" },
      { name: "apple-mobile-web-app-status-bar-style", content: "default" },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@500;600;700&family=Barlow:ital,wght@0,400;0,500;0,600;1,400&display=swap",
      },
      // The club badge, served from the site itself so search engines show it.
      { rel: "icon", href: `${base}favicon.ico`, sizes: "any" },
      { rel: "icon", type: "image/png", sizes: "48x48", href: `${base}favicon-48x48.png` },
      { rel: "icon", type: "image/png", sizes: "96x96", href: `${base}favicon-96x96.png` },
      { rel: "icon", type: "image/png", sizes: "192x192", href: `${base}icon-192.png` },
      { rel: "apple-touch-icon", sizes: "180x180", href: `${base}apple-touch-icon.png` },
      { rel: "manifest", href: `${base}manifest.webmanifest` },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
        <SeoLinks />
      </head>
      <body className="site-light">
        {children}
        <Scripts />
      </body>
    </html>
  );
}

const SITE_URL = "https://nordiccapitals.fi";
// Pages only for signed-in people: kept out of Google.
const PRIVATE_PAGES = /^\/(admin|app|portal|signin|reset-password)(\/|$)/;

/**
 * One address per page for Google: the canonical link is the page's final
 * address on nordiccapitals.fi, with the trailing slash GitHub Pages redirects
 * to. Private pages get noindex instead.
 */
function SeoLinks() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const path = pathname.startsWith(base) ? `/${pathname.slice(base.length)}` : pathname;
  if (PRIVATE_PAGES.test(path)) return <meta name="robots" content="noindex, nofollow" />;
  const url = `${SITE_URL}${path.endsWith("/") ? path : `${path}/`}`;
  return (
    <>
      <link rel="canonical" href={url} />
      <meta property="og:url" content={url} />
    </>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const router = useRouter();

  // On GitHub Pages every page is pre-built at deploy time, so its content is
  // a snapshot. Once the page has loaded, fetch the latest data (news, squad,
  // club details...) and update it, so dashboard edits show without a redeploy.
  useEffect(() => {
    if (!import.meta.env.SSR && import.meta.env.VITE_STATIC_SITE === "true") {
      void queryClient.invalidateQueries().then(() => router.invalidate());
    }
  }, [queryClient, router]);
  // Makes the site installable as an app and able to show notifications.
  useEffect(() => {
    registerServiceWorker();
  }, []);
  // The dashboard has its own navigation.
  const isAdmin = useRouterState({
    select: (state) => /^\/admin(\/|$)/.test(state.location.pathname),
  });

  return (
    <QueryClientProvider client={queryClient}>
      <div className="flex min-h-screen flex-col">
        {!isAdmin && <Header />}
        <main className="flex-1">
          {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
          <Outlet />
        </main>
        {!isAdmin && <Footer />}
      </div>
      <Toaster />
    </QueryClientProvider>
  );
}
