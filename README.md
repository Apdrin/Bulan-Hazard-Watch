# Bulan Hazard Watch

Next.js 14 + Supabase. The system collects hazard data from other websites, saves it in its own database, and lets barangay staff turn it into advisories for residents.

## What it does

**Data it collects (from other websites)**

| Source | What | How |
|---|---|---|
| USGS Earthquake Catalog | Earthquakes within 500 km of Bulan, last 30 days, magnitude 3+ | public API, no key |
| Open-Meteo | Current weather and 4-day forecast for Bulan | public API, no key |
| Inquirer, Rappler, Manila Bulletin | Stories that mention typhoon, earthquake, flood, Sorsogon, Bicol, Bulusan, PHIVOLCS, PAGASA, etc. | public RSS feeds |

**Workflow**

1. Staff opens the dashboard (it refreshes automatically when the data is more than 60 minutes old, or press **Refresh data now**).
2. The server fetches the three sources, converts them into rows, and saves only the items it has not saved before.
3. Each earthquake or forecast gets a level (**Info / Advisory / Warning**) from simple rules. Advisory and Warning items enter the **Alert queue** as *New*.
4. Staff **Acknowledge** the alert, then **Write advisory** for residents (status *Advisory Posted*).
5. Residents see active advisories on their dashboard and the Advisories page.
6. Staff **Resolve** the alert when the situation is over.
7. Staff can also post a **manual advisory** for things the websites do not cover (volcano alert level, typhoon signal).

**Alert rules (simplified, set in `lib/hazard.js` and `lib/config.js`)**

- Earthquake: Warning if magnitude 6+, or magnitude 5+ within 150 km. Advisory if magnitude 5+, or magnitude 4+ within 100 km. Otherwise Info.
- Rain forecast: Advisory at 50 mm/day, Warning at 100 mm/day.
- Wind gusts forecast: Advisory at 60 km/h, Warning at 90 km/h.

> These levels are the system's own rules, not official PHIVOLCS or PAGASA warnings. The dashboard says so, and staff verify each alert before posting an advisory.

## 1. Create the Supabase project (free)

1. Go to https://supabase.com, create a project, wait for it to finish setting up.
2. **SQL Editor -> New query**, paste all of `supabase/schema.sql`, click **Run**. If the schema was already installed, run the file again to apply the table privileges; row-level security still controls which rows residents and staff can access.
3. **Authentication -> Providers -> Email**: turn **off** "Confirm email" (so registering is instant).
4. **Project Settings -> API Keys** (or the **Connect** button): copy the **Project URL** and the **anon public** key (newer dashboards may call it the "publishable" key; use the legacy `anon` key if login fails). Never use the `service_role` / secret key.

(You can reuse the Supabase project from the barangay version; the `profiles` table and roles are compatible.)

## 2. Run it locally (Windows)

```
copy .env.example .env.local
```

Open `.env.local` in Notepad and paste your URL and anon key. Then:

```
npm install
npm run dev
```

Open http://localhost:3000. Restart `npm run dev` whenever you change `.env.local`.

### AI features (Gemini)

1. Create a Gemini API key in [Google AI Studio](https://aistudio.google.com/apikey).
2. Add `GEMINI_API_KEY=your-key` to `.env.local` and keep it private (do not use a `NEXT_PUBLIC_` name or commit it).
3. Optionally set `GEMINI_MODEL=gemini-3.5-flash-lite`; this is the default model.
4. Restart the app. Staff can open an alert, choose **Write advisory**, then **Draft with AI**. The generated text is editable and is never posted automatically.
5. Residents can choose **Explain this advisory** on the dashboard or Advisories page, then select English or Filipino. The explanation is based on a published advisory; its source and posting time are shown alongside it.

AI requests send relevant hazard/advisory text and source details to Google. Do not put personal or confidential information in those fields. Google’s free-tier terms may allow submitted content to be used to improve its products; check the current [Gemini API pricing and terms](https://ai.google.dev/gemini-api/docs/pricing) before using real or sensitive data. Free-tier access is subject to model availability and quotas.

## 3. Create the sample accounts

1. Register a resident at `/register`, for example `resident@test.com`.
2. Register another account, for example `staff@test.com`.
3. In Supabase **SQL Editor**, promote it:

```sql
update public.profiles
set role = 'staff'
where id = (select id from auth.users where email = 'staff@test.com');
```

4. Log out and log in as staff. Put both sets of credentials in your submission.

## 4. Try the whole workflow (for the demo)

1. Log in as **staff**. The dashboard fetches data automatically (or press **Refresh data now**).
2. Open **Alert queue**. If there are no alerts (a quiet week), post one with **Post a manual advisory**.
3. Acknowledge an alert, write and post an advisory, then log in as **resident** in another browser window to see it.

## 5. Deploy to Vercel (free)

1. Push this folder to a GitHub repository (`.env.local` is git-ignored).
2. On https://vercel.com, **Add New -> Project**, import the repository.
3. Add `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `GEMINI_API_KEY` to the deployment environment.
4. Deploy. The URL is your "Working application URL". If a refresh ever times out on the free plan, press the button again.

## Project structure

```
app/
  login, register          Authentication
  dashboard                Weather, active advisories, recent earthquakes, refresh button (staff)
  events                   Every collected item, filter by type and level
  advisories               Active and past advisories for residents
  staff/alerts             Alert queue: acknowledge, advisory, resolve, manual advisory
  api/refresh              Server route that fetches USGS, Open-Meteo and the news feeds
  api/ai/advisory-draft    Staff-only Gemini advisory draft endpoint
  api/ai/advisory-explanation Resident-accessible explanation for published advisories
components/                AuthProvider (login state + role guard), Navbar, Badges
  AdvisoryExplainer        Plain-language advisory explanation in English or Filipino
lib/config.js              Location, thresholds, news feeds, keywords
lib/hazard.js              Distance, alert-level rules
lib/ingest.js              Turns USGS / Open-Meteo / RSS data into database rows
lib/rss.js                 Small RSS/Atom parser (no extra packages)
supabase/schema.sql        Tables, triggers, Row Level Security
```

## Database tables

| Table | Purpose |
|---|---|
| `profiles` | One row per user: full_name, role (resident / staff) |
| `hazard_events` | Every item: type, source, title, level, status, staff_note, advisory_text, occurred_at, handled_by |
| `weather_snapshots` | One row per refresh with the latest Open-Meteo data (JSON) |

Security is enforced by Row Level Security: everyone logged in can read, only staff can add or change events, and the refresh route only runs for staff.

## Mapping to the project requirements

| Requirement | Where |
|---|---|
| Working interface and navigation | Navbar, all pages |
| Forms and features | Register, login, manual advisory, acknowledge / advisory / resolve |
| Database connection | Supabase (`lib/supabase.js`) |
| Save and display records | Refresh saves events; dashboard, events and advisories display them |
| Update records | Staff change status, notes and advisory text |
| Complete workflow | Fetch -> New -> Acknowledged -> Advisory Posted -> Resolved |
| Deployed URL | Vercel |

## Limits to mention in your paper

- USGS lists mostly magnitude 4+ events in the Philippines, so small local quakes are often missing. PHIVOLCS is the official source.
- Forecast alerts use fixed thresholds and are saved once; the first forecast value for a day is kept.
- Data refreshes when staff open the dashboard or press the button (there is no background scheduler).
- If a news site changes or blocks its feed, that source is skipped and the refresh message says which one.

## Ideas for the "twist" (ask your instructor to approve one)

- **AI advisory writer:** staff press a button and an AI drafts the advisory in plain English, Filipino or Bikol from the alert details; staff edit and post.
- **SMS or email alerts** to residents when an advisory is posted.
- **Map view** of earthquake epicenters around Bulan.
