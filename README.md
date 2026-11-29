# MyKeep (Extended)

Personal notepad built on Cloudflare Workers, D1, and Workers KV.

## Features

- **Notes & Checklists**: Create, edit, pin, archive, color, label, and search notes.
- **Markdown & Code Blocks**: Render Markdown and fenced code blocks (```` ```lang ````) with syntax highlighting, copy, and file download.
- **Images & Documents**: Store images and documents (up to 20 MB) in a single Workers KV namespace (`MyKeepDB`).
- **Themes & Layouts**: Light, GitHub Dark, and System themes, 5 accent colors, and responsive Grid / List views.
- **Auth & Backups**: SHA-256 `APP_PASSWORD` login with persistent `HttpOnly` sessions, ZIP export/restore, and Google Keep import.

## Setup

### Deploy to Cloudflare

Fork this repository, click below, connect your GitHub account, and choose your forked repository. Cloudflare will automatically provision the D1 database and `MyKeepDB` KV namespace from `wrangler.jsonc`.

<a href="https://deploy.workers.cloudflare.com"><img src="https://deploy.workers.cloudflare.com/button" alt="Deploy to Cloudflare" height="30"></a>

Set `APP_PASSWORD` as a SHA-256 hex digest in the Cloudflare dashboard (or via `npx wrangler secret put APP_PASSWORD`):

```sh
node -e "console.log(require('crypto').createHash('sha256').update('your-password').digest('hex'))"
```

### Production Manual Setup

```sh
npm install
npx wrangler d1 create mykeep
npx wrangler kv namespace create MyKeepDB
```

Update `wrangler.jsonc` with your D1 and KV IDs, apply remote migrations, set your hashed `APP_PASSWORD` secret, and deploy:

```sh
npx wrangler d1 migrations apply mykeep --remote
npx wrangler secret put APP_PASSWORD
npm run deploy
```

### Local Development & Testing

```sh
npm install
npm run db:local
```

Copy `.dev.vars.example` to `.dev.vars` and set `APP_PASSWORD=<sha256-hex>`, then start the dev server or run the test suite:

```sh
npm run dev
npm test
```

## Credits

Based on [MyKeep](https://github.com/kishi27/MyKeep).
