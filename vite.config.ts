import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import tsConfigPaths from "vite-tsconfig-paths";

// GitHub Pages build: set GITHUB_PAGES=true (and optionally BASE_PATH=/repo-name/).
// Prerenders every public page to static HTML in dist/client.
const isGithubPages = process.env.GITHUB_PAGES === "true";
const basePath = process.env.BASE_PATH || "/";

const staticPages = [
  "/",
  "/teams",
  "/fixtures",
  "/achievements",
  "/news",
  "/about",
  "/contact",
  "/signin",
  // Where the installed app opens; it forwards to the player page or dashboard.
  "/app",
  // These contain only an empty shell. The dashboard loads in the browser after sign-in.
  "/admin",
  "/admin/account",
];

export default defineConfig({
  ...(isGithubPages
    ? {
        base: basePath,
        // Tells the app its pages are pre-built snapshots, so it refreshes
        // their data in the browser (see RootComponent in __root.tsx).
        define: { "import.meta.env.VITE_STATIC_SITE": JSON.stringify("true") },
      }
    : {}),
  css: { transformer: "lightningcss" },
  resolve: {
    alias: { "@": `${process.cwd()}/src` },
    dedupe: [
      "react",
      "react-dom",
      "react/jsx-runtime",
      "react/jsx-dev-runtime",
      "@tanstack/react-query",
      "@tanstack/query-core",
    ],
  },
  server: { port: 8080 },
  // The prerender step starts a local preview server to read each page from.
  preview: { host: "127.0.0.1" },
  plugins: [
    tailwindcss(),
    tsConfigPaths({ projects: ["./tsconfig.json"] }),
    tanstackStart({
      importProtection: {
        behavior: "error",
        client: { files: ["**/server/**"], specifiers: ["server-only"] },
      },
      // src/server.ts wraps TanStack Start's server entry with our SSR error page.
      server: { entry: "server" },
      ...(isGithubPages
        ? {
            router: { basepath: basePath },
            pages: staticPages.map((path) => ({ path })),
            prerender: { enabled: true, autoStaticPathsDiscovery: false },
          }
        : {}),
    }),
    viteReact(),
  ],
});
