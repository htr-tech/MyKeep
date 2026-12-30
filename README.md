# MyKeep (Extended)

Personal notepad built on Cloudflare Workers, D1, and Workers KV.

## Features

- **Notes & Checklists**: Create, edit, pin, archive, color, label, and search notes.
- **Markdown & Code Blocks**: Render Markdown and fenced code blocks (```` ```lang ````) with syntax highlighting, copy, file download, inline badges and embedded images.
- **Rich Previews**: YouTube video embeds, link previews, and up to 20 MB images/documents stored in a single Workers KV namespace (`MyKeepDB`).
- **Themes & Layouts**: Light and Dark modes, three interface styles (Minimal, Bento, Neobrutalism), 6 accent colors, responsive Grid / List views, and collapsible sidebar.
- **Auth & Backups**: SHA-256 `APP_PASSWORD` login with persistent `HttpOnly` sessions, ZIP export/restore, and Google Keep import.

## Screenshots

### Neobrutalism

| Light grid (pinned + sidebar) | Reader with image |
| --- | --- |
| ![Neobrutalism light grid](images/01-grid-light-neobrutalism.jpg) | ![Neobrutalism reader](images/02-reader-image.jpg) |

| YouTube embed | Settings | Dark grid |
| --- | --- | --- |
| ![Neobrutalism YouTube embed](images/03-reader-youtube-embed.jpg) | ![Neobrutalism settings](images/04-settings-light-neobrutalism.jpg) | ![Neobrutalism dark grid](images/05-grid-dark-neobrutalism.jpg) |

### Bento

| Light grid (pinned + sidebar) | Reader with image |
| --- | --- |
| ![Bento light grid](images/01-grid-light-bento.jpg) | ![Bento reader](images/02-reader-image-bento.jpg) |

| YouTube embed | Settings | Dark grid |
| --- | --- | --- |
| ![Bento YouTube embed](images/03-reader-youtube-embed-bento.jpg) | ![Bento settings](images/04-settings-light-bento.jpg) | ![Bento dark grid](images/05-grid-dark-bento.jpg) |


## Setup

### Deploy to Cloudflare

[![Deploy to Cloudflare Workers](https://deploy.workers.cloudflare.com/button.svg)](https://deploy.workers.cloudflare.com/?url=https://github.com/htr-tech/MyKeep)


Set `APP_PASSWORD` as a SHA-256 hex digest in the Cloudflare dashboard (or via `npx cf workers secrets update APP_PASSWORD --worker mykeep --type secret_text --text <sha256-hex>`):

```sh
node -e "console.log(require('crypto').createHash('sha256').update('your-password').digest('hex'))"
```

If you already have a `MyKeepDB` KV namespace with attachments, set `MYKEEP_KV_NAMESPACE_ID` to that namespace ID in your environment variables before deploying or running `npm run dev`. Without it, Cloudflare will provision a new KV namespace. D1 (`mykeep`) is resolved by name.

### Production Manual Setup

```sh
npm install
npx cf d1 create mykeep
npx cf kv namespaces create --title MyKeepDB
```

Update `cloudflare.config.ts` with your KV namespace ID (and D1 ID if you want to pin it), set the hashed `APP_PASSWORD` secret, apply remote migrations, and deploy:

```sh
npx cf d1 migrations apply <d1-database-uuid>
npm run deploy
```

`npm run deploy` runs the `MYKEEP_KV_NAMESPACE_ID` guard, a read-only production D1 migration check (`npm run db:check`), and `cf deploy --prebuilt`.

### Local Development & Testing

```sh
npm install
MYKEEP_KV_NAMESPACE_ID=<your-kv-namespace-id> npm run dev
```

Start `cf dev` once to initialize the local D1 database before running migrations:

```sh
npm run db:local
npm test
```

## Credits

Based on [MyKeep](https://github.com/kishi27/MyKeep).