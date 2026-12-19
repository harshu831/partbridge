# PartBridge (MVP)
Find the part. Restart the line.

## Setup
1. Create a Supabase project. In the SQL editor run `schema.sql`.
2. Auth > Providers > Email. For quick demos turn off "Confirm email".
3. `cp .env.example .env` and add your project URL and anon key.
4. `npm install && npm run dev`
5. Register a **supplier** account, then run `seed.sql` (adds clearly labelled [DEMO] inventory in Hingna MIDC).
6. Register a **factory** account (area Hingna MIDC), search "6205-2RS" or post an urgent request for it, send an enquiry, track the request to Fulfilled.
7. Make an admin: sign up normally, then run `update profiles set role='admin' where id='<user uuid>';`

## Deploy
`npm run build`, then host `dist/` on Vercel or Netlify with the two VITE_ env vars. The anon key is safe in the browser because Row Level Security guards every table.

## Not included / fallbacks
- Map: not integrated. Distances are area-to-area estimates (approximate centroids in `src/matching.ts`; verify them).
- Image upload: not implemented (needs a Supabase Storage bucket).
- Stock is supplier-reported, never verified in real time.
