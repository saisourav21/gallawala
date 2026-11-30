# Gallawala

Voice first billing, stock and customer credit starter for neighbourhood shops. Built with Next.js App Router, NextAuth Google sign in, Groq interpretation and Supabase persistence. The landing page and a local demo are available without API credentials.

## Run locally

1. Copy `.env.example` to `.env.local` and fill in your credentials.
2. Create a Supabase project and run [`supabase/schema.sql`](./supabase/schema.sql) in its SQL editor. Rerun it after updates that change the schema; this version adds `sales.bill_id` so each confirmed customer draft stays grouped as a separate bill. In Supabase API settings, expose the `next_auth` schema as well as `public` so the NextAuth adapter can reach its tables.
3. Add `http://localhost:3000/api/auth/callback/google` to the Google OAuth redirect URIs.
4. Install packages with `npm install`, then start with `npm run dev`.

## Run the public demo with Docker

Run `docker compose up --build` and open `http://localhost:3000`. This launches the local demo without external API credentials; demo changes stay in that browser. Docker excludes `.env.local` and other secret files from the build context. Do not use the local demo secret as a production secret.

The Google OAuth flow requires `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `NEXTAUTH_URL`, and `NEXTAUTH_SECRET`. When Supabase credentials are set, NextAuth uses the adapter tables in the `next_auth` schema for account and session storage. Supabase persistence requires the project URL and service role key; the service role key is server-only. Do not put it in a `NEXT_PUBLIC_` variable. Set `SARVAM_API_KEY` for speech transcription and `GROQ_API_KEY` for utterance interpretation. Without Groq, a small English phrase parser is available for the demo.

## Voice integration

The sale screen records one complete conversation (up to four minutes) and posts it to `/api/transcribe` when recording is stopped. Short recordings use Sarvam's `saaras:v4` speech-to-text endpoint; recordings longer than 25 seconds use Sarvam's batch transcription job, then the complete transcript is sent to Groq once for bill extraction. The server uses automatic language detection (`unknown`) so Odia, Hindi, and English can be detected. `SARVAM_API_KEY` remains server-side. Microphone access requires HTTPS in deployment (localhost is allowed).

Active sale supports multiple explicit customer threads. Create one with **+ New Customer** or say “naya customer”; switch with the customer tab or say “customer ek”, “customer do”, and so on. Each thread has its own transcript and bill draft. This is command-based demo routing, not speaker diarization; acoustic speaker clustering remains a future roadmap item.

## Persistence and calculations

`/api/confirm-sale` requires a signed in user, resolves their shop server-side, and calls the `confirm_sale` SQL function. Each confirmed draft gets one `bill_id`, shared by all its sale rows; sale rows and inventory changes happen in one database transaction. Existing stock is decremented; an unknown item is created at zero stock on confirmation, per the new-item flow. The dashboard reads all-time sale rows and groups them by India calendar day. Estimated profit is a placeholder estimate of 12% of sales, since purchase costs are not in the requested schema.

The disconnected/demo path uses browser local storage so the main sale flow can be explored without credentials. Its records are local to that browser and are not shared across devices. Use the landing page’s **Explore the demo** button to open it.

## Deploy to Vercel

Import this folder as a Next.js project, add the environment variables above in Vercel, configure the production Google OAuth callback as `https://YOUR_DOMAIN/api/auth/callback/google`, and deploy. Run the schema once against the production Supabase project before using persistence.
