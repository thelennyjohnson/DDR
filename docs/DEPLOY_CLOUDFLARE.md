# Deploy the gallery server (Cloudflare Worker + D1)

Needs a computer with Node 20+ and your free Cloudflare account. Never paste passwords or tokens into chat.

1. `cd worker && npm install`
2. `npx wrangler login` (opens your browser to sign in)
3. `npx wrangler d1 create ddr-gallery`. Copy the `database_id` it prints into `wrangler.toml` (replace PASTE_ID_...).
4. `npx wrangler d1 execute ddr-gallery --remote --file=schema.sql`
5. `npx wrangler secret put ADMIN_TOKEN`: type a long random password. It lets only you delete dances.
6. `npx wrangler secret put SALT`: type any long random text. It scrambles visitors' IP addresses.
7. `npx wrangler deploy`. It prints the address, like `https://ddr-gallery.<you>.workers.dev`.

Send that address (it is public, not secret) to Claude. The game and gallery will use it.

## API
GET /api/dances?sort=popular|new. POST /api/dances {name,data,bpm}. GET /api/dances/:id. POST /api/dances/:id/play|challenge|reshare|report. DELETE /api/dances/:id with `Authorization: Bearer <ADMIN_TOKEN>`.

Rules: 5 publishes per hour per person; 3 reports hide a dance; names 3 to 30 characters with a short blocked-word list. Free limits are on Cloudflare's pricing page: check them if traffic grows.

## Removing a bad dance
`curl -X DELETE -H "Authorization: Bearer YOUR_TOKEN" https://YOUR-ADDRESS/api/dances/DANCE_ID`
