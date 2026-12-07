# Nordic Capitals Cricket Club

The website and club management system for Nordic Capitals Cricket Club, Finland: the public site at [nordiccapitals.fi](https://nordiccapitals.fi), the player page and the admin dashboard.

## Development

You need Node.js and npm.

```sh
npm i
npm run dev
```

The site is built with TanStack Start, React and Tailwind CSS, with Supabase for the database, sign-in and email functions (`supabase/`).

## Deploying

Pushing to `main` builds the static site and deploys it to GitHub Pages (see `.github/workflows/deploy-pages.yml`).
