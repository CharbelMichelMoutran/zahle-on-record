# Zahle on Record

**A shared, add-only record of every building in Zahle, Lebanon, so civil engineers and Red Cross volunteers never have to inspect a building from scratch, especially after an earthquake.**

**Live:** https://zahleonrecord.org · **Stack:** Next.js 16, React 19, TypeScript, Leaflet, Supabase (Postgres + PostGIS), Claude API, Vercel

![The landing page of Zahle on Record](docs/screenshots/landing.webp)

![The engineer map: 4,595 buildings from OpenStreetMap, coloured by their last record](docs/screenshots/engineer-map.webp)

> **Status:** a working portfolio demo. Login is switched off, so anyone with the link can use both maps. No engineer, municipality or Red Cross team uses it yet.

---

## Why I built this

In Lebanon, buildings fall on the families living inside them, and almost no one has the records to see it coming. On 8 February 2026, a six-storey building in Bab al-Tabbaneh, Tripoli, collapsed on the people living in it. Thirteen died. One of them was three years old. Some of the buildings that fell in Tripoli that winter were not on any risk list, because there was no money to inspect them in detail.

I was born and raised in Zahle, in Rassieh. I have watched too many people be buried under rubble. Before writing any code, I talked to engineers in Lebanon. **They said the same three things: the records are missing, every inspection starts from scratch, and a shared record would help.** Inspections do happen, but the results sit on paper in an office, or nowhere, so the next engineer can't see the last visit.

Zahle also sits in the Bekaa valley, which the 1759 earthquake (magnitude 7.4) ruined. The faults are still there. After an earthquake, the first question is simple: can people go back inside? The Order of Engineers once looked at having Red Cross volunteers do these first checks. The technology wasn't ready, because a volunteer isn't a structural engineer.

So I built two things: **a lasting record of every building in my hometown, and a phone safety check that a Red Cross volunteer can run after an earthquake, with Claude reading the photos beside them.**

This is a decision-support tool, not a safety certification. Claude's suggestions are unvalidated (see [Honest bottlenecks](#honest-bottlenecks)). A person makes every call.

## What it does

One website, one database, two maps.

| Layer | Who | What they can do |
|---|---|---|
| **The record** | Everyone | Every building in central Zahle (4,595 outlines from OpenStreetMap) has a history. Reports and assessments are **added, never edited or deleted**. The database refuses any change. |
| **Engineer map** (`/engineer`) | Civil and structural engineers | Open a building, read its whole history, write a professional report (only the rating is required). Ask the map questions in plain words and get a ranked list. |
| **Volunteer map** (`/volunteer`) | Red Cross volunteers, EMTs, rescuers | Run a 9-step building safety check on a phone, based on ATC-20. Use "Near me" to find the next building to visit. |
| **Claude** | Helps both | Reads each photo and suggests damage ratings with a confidence score, draws a line sketch of the facade, proposes a posting, writes a 2 to 4 line summary of each building's record, and turns typed questions into search filters. |

**How the map shows a building:**
- An engineer report **fills** the building: green (good), yellow (needs work) or red (imminent risk).
- A volunteer posting newer than the last engineer report **colours only the outline**, labelled "not yet reviewed by an engineer".
- **Green fades to dark grey after 6 months**, so nothing reads as safe forever. Yellow and red never fade.

| Volunteer safety check (phone) | Ask the map (engineer) |
|---|---|
| ![Step 1 of 9 of the volunteer assessment, with the location Claude filled in from the map](public/landing/assessment.webp) | ![The Ask panel: a typed question, how Claude read it, and a ranked list with Claude's next step](public/landing/ask.webp) |

![A building posted unsafe by a volunteer, outlined on the engineer map, with Claude's debrief of its record](public/landing/engineer-map.webp)

The safety check follows the [ATC-20](https://www.atcouncil.org/atc-20) method that US engineers have used since 1989, adapted for Lebanon:
- **Scene safety comes first** (4 checks: gas, fire, live wires, falling rock). If any is present, the check stops and the app orders an evacuation.
- It lists **the 7 ways buildings here are actually built**, from traditional stone to a concrete frame with an open ground floor. Addresses go down to the cadastral plot.
- There are **17 damage checks**. Each is rated None, Moderate, Severe or Not seen, with one line describing each level.
- There are photos at every step, and a final actions page (shut off gas, call Civil Defense or an engineer).

## How it works

```mermaid
flowchart LR
    OSM["OpenStreetMap<br/>(Overpass API)"] -- "one-time import script" --> DB
    subgraph Browser
        E["Engineer map"]
        V["Volunteer map"]
    end
    E & V -- "JSON over HTTPS" --> API["Next.js route handlers<br/>(Vercel, server only)"]
    API -- "secret key, server only" --> DB[("Supabase Postgres + PostGIS<br/>append-only triggers")]
    API --> ST[("Supabase Storage<br/>private photo bucket")]
    API -- "photo or question" --> C["Claude API<br/>(Sonnet 5.5)"]
    C -- "JSON in a fixed schema" --> API
    API -- "checked value by value (zod)" --> R["Priority formula<br/>src/lib/priority.ts"]
    R --> E & V
```

1. **Buildings:** `scripts/import-osm-buildings.ts` copies building outlines for central Zahle from OpenStreetMap once. Each building gets its own permanent id, and the OSM id is kept only as a reference.
2. **Reading:** the browser never talks to the database. Every read and write goes through a server route that holds the secret key. Public database roles have no access at all.
3. **Writing:** reports and assessments are saved by Postgres functions that check the input, apply rate limits, and refuse duplicates. A trigger blocks every `UPDATE` and `DELETE` on the record tables.
4. **Claude:** each call asks for output in a fixed schema (`zodOutputFormat`). The server checks the answer again before anything is shown or stored.
5. **Ranking:** one plain TypeScript formula orders every list. Claude never decides the order.

### Design choices I'd defend in an interview

| Choice | Why | Alternative I rejected |
|---|---|---|
| **Append-only record, enforced by a database trigger** | The whole value is trust in the history. A rule in app code can be bypassed by a bug or a new route. A trigger can't. | Soft-delete flags or edit history in app code. These are easier, but only as safe as every future line of code. |
| **Claude fills in a form; it never writes database queries** | A question like "unsafe buildings Claude was sure about" becomes a flat set of fields. Each value is matched against fixed lists, and anything else is dropped. The app shows "Searched for: …" so a misreading is visible. | Text-to-SQL. It's more flexible, but a wrong or hostile query would run on the real record. |
| **A written ranking formula instead of letting Claude rank** | People's homes are being ranked. The formula is in one file, its steps are shown on the landing page, and its known biases are listed. Anyone can argue with it. | Asking Claude for "most urgent first". That's opaque, it can change between runs, and nobody can audit it. |
| **Decisions made alone go up the list** | A posting made without Claude, or against Claude, is checked before one where Claude agreed. A single opinion gets a second one first. | Trusting the volunteer's posting at face value, or trusting Claude's. |
| **A person has the last word, with no friction** | Overriding Claude never asks for a reason. Downgrading Claude's posting shows a warning but is never blocked. A tool that slows a volunteer at a damaged building won't get used. | Requiring a reason for each override. That gives better data, but I judged it worse for adoption in the field. |
| **Outlines copied from OSM into my own table** | OSM ids change when the map is edited. A record has to point at the same building for decades. | Reading OSM live. There'd be no import step, but history could end up attached to the wrong building. |
| **Every database call goes through the server** | Row-level security on and no public grants: one rule, easy to check. | The Supabase client in the browser with row-level security policies. That means fewer routes, but more rules to get exactly right. |
| **Canvas rendering for 4,595 buildings** | Leaflet's canvas renderer draws thousands of polygons without a DOM node for each. | SVG layers. These are easier to style and focus by keyboard, but heavier (and see the keyboard bottleneck below). |
| **Claude Sonnet 5.5, not Opus** | Cost on an open demo link. Switching is one line in `src/lib/claude.ts`. | Opus everywhere. It may read photos better, but I haven't measured that. |
| **Two separate copies of the map screens** | The engineer and volunteer maps were expected to grow apart, and copies let each change without breaking the other. | One shared component with role flags. This means less code. In hindsight it may have been the better call (bottleneck 5). |

## The hard technical part: putting an AI next to a volunteer without letting it decide

There is no model training in this project. **The hard part was making a general-purpose model safe to use in a life-safety workflow:** it should help a volunteer who isn't an engineer, it should never be blindly trusted, and its mistakes should be visible.

**What I tried and what I kept.** Nothing here was scored against ground truth, so the table has no accuracy column (see bottleneck 1).

| What I tried | What happened | What I kept, and why |
|---|---|---|
| Claude fills the full, strict, nested search schema directly | The strict schema compiled to a grammar **too large for Claude's structured-output API** | A **flat form of plain strings and numbers** for Claude, then `fromClaude()` maps each value onto the strict schema and drops anything not allowed (`src/lib/query-filter.ts`) |
| Claude rates damage from photos with no measure of certainty | A volunteer can't tell a sure answer from a guess | **A confidence score (0 to 100) per rating and per posting.** The ranking uses it only inside the group where the volunteer agreed with Claude, because it's Claude's own guess, not a measured accuracy |
| A third map for residents (sign-in, their own building) | Built on 17 Nov, then **removed on 22 Nov**. An earlier plan had already flagged that a public map of building status could make "not yet inspected" read as "suspect" | Two professional audiences only: engineers and volunteers |
| Real accounts with sign-up, approval and hashed passwords | Built and working, but it blocks anyone trying the demo | **Login frozen behind one flag** (`LOGIN_FROZEN` in `src/lib/maps.ts`). The code stays, and reports are signed by stand-in accounts |
| One colour per building, from its newest record | A volunteer's quick posting would hide an engineer's detailed report | **The engineer fills the building and the volunteer colours only the outline,** until an engineer reviews it |
| Claude's sketch of the facade | Claude returns lines, boxes and damage marks on a 0 to 100 grid, and the app draws them | Kept, with the rule "draw only what is visible: no hidden sides, no invented floors". Its accuracy is unmeasured |

**What I learned**
- **Structured output is necessary, not sufficient.** The schema guarantees the shape of Claude's answer, not its sense. Every value still needs checking against the app's own lists.
- **Design for disagreement.** The useful signal isn't "Claude said unsafe". It's "the volunteer and Claude disagreed". That became a ranking group.
- **Writing down a ranking formula forces honesty about its biases.** For example, a building nobody has inspected isn't ranked at all, so neighbourhoods with fewer visits show up less. The landing page lists five biases like this.
- **Making things append-only in the database changes how you build everything else:** duplicate-save protection (`client_request_id`), no edit buttons, corrections added as new entries.
- **Cut features that fight the main goal,** even after building them (the resident map, and real login for the demo).

## Results

Every number below comes from the code or the live database (checked 21 Dec 2026).

| What | Number | Source |
|---|---|---|
| Buildings on the map | **4,595** | `buildings` table, from the OSM import |
| Engineer reports in the live record | 0 | `reports` table (earlier test reports were deleted once, before launch) |
| Volunteer assessments in the live record | 2 (both demo, both saved without Claude) | `assessments` table |
| Claude calls logged in production | 15 (3 photo, 3 posting, 9 question) | `claude_calls` table |
| Automated tests | **15 passing** (`npm test`) | `tests/` |
| Database migrations | 14 | `supabase/migrations/` |
| Server API routes | 15 | `src/app/api/` |
| TypeScript in `src/` | about 14,700 lines | `git ls-files src` |
| Claude photo-rating accuracy | **Unmeasured** | No labelled test set yet |
| Claude latency per call | Unmeasured | Not logged |
| Claude cost per assessment | Unmeasured | Not logged; cost guard of 150 calls per visitor per hour |
| Page load and map render speed | Unmeasured | |
| Hosting cost | Domain $9.99 for the first year (renews at $10.99); other hosting costs not tracked | Vercel domain purchase |

## Honest bottlenecks

1. **Nobody knows how well Claude reads damage.** Claude rates 17 ATC-20 checks from photos, but I have no labelled set of Lebanese damage photos to compare against an engineer's ratings. Only 3 photo calls have ever run in production. *Next:* collect photos with ratings from engineers I know, then measure agreement per check, especially how often Claude misses "Severe". Missing an unsafe building is the costly error.
2. **No real users.** The live record has 0 engineer reports and 2 demo assessments. Adoption depends on the Order of Engineers or a municipality requiring it, and I left that out of scope on purpose. *Next:* one conversation with whoever decides what engineers must submit.
3. **The open demo link is not safe for real data.** With login frozen, anyone can read every building and save reports, limited to 10 per hour per map and 300 a day. Reports can be backdated. *Next:* turn login back on (the code exists) before any real use.
4. **Saving has not been tested end to end on the live site.** To keep fake records out of an append-only database, I tested the form and the server's checks, but not a real save, photo upload, or Claude's photo reading on the live site. The 15 tests cover only pure logic: the ranking, map fading and Claude's filter checks. *Next:* a separate test database and browser tests that save for real.
5. **The two map screens are copies.** `src/components/engineer/` and `src/components/emt/` share most of their code, so every fix lands twice. *Next:* merge them into shared components now that their features have settled.
6. **Accessibility gaps.** Buildings drawn on the canvas can't be selected with a keyboard. A mouse wheel pans instead of zooming. Only Chrome has been checked, at desktop and phone sizes. Safari, Firefox and Arabic text entry have not. *Next:* a keyboard-reachable building list and cross-browser checks.
7. **Base map tiles come from the public OpenStreetMap tile server.** That's fine for a demo, but its usage policy doesn't allow heavy production traffic. *Next:* a tile provider or self-hosted tiles.
8. **Photos from abandoned assessments stay in storage.** They're small and private, but there's no cleanup job.

## Tech stack

| Tool | What it does in this project |
|---|---|
| Next.js 16 (App Router) | Pages for the landing, both maps and the frozen login screens; 15 server routes that hold the database and Claude keys |
| React 19 | All interface: map trays, report form, 9-step assessment, Ask panel |
| TypeScript | The whole codebase, including scripts (run directly by Node) |
| Tailwind CSS 4 | Styling, with the design tokens in `globals.css` |
| Leaflet | The map: canvas-drawn building outlines, the hillshade overlay, custom trackpad and zoom handling |
| OpenStreetMap | Base map tiles, plus the source of every building outline |
| Overpass API | Queries OSM for the central Zahle buildings during the one-time import |
| Supabase Postgres + PostGIS | The record: buildings as MultiPolygons, reports, assessments, debriefs; append-only triggers; rate limits; report numbering |
| Supabase Storage | A private bucket for assessment and report photos |
| Supabase CLI | Applies the migrations in `supabase/migrations/` |
| Claude API (Sonnet 5.5) | Photo reading, facade sketches, posting proposals, record summaries, report remarks, turning questions into filters (`src/lib/claude.ts`) |
| `@anthropic-ai/sdk` | Calls Claude with `messages.parse` and a zod output schema |
| zod | Defines Claude's output schemas and the strict search filter that every answer is checked against |
| Vercel | Hosting and the `zahleonrecord.org` domain |
| Vercel Web Analytics | Page-view counts (added in `layout.tsx`; works once switched on in Vercel) |
| motion | Spring animations: map fly-to, trays, landing page |
| lenis | Smooth scrolling on the landing page |
| server-only | Makes the build fail if server code (keys, Claude) is imported into the browser |
| sharp | Scripts: renders the hillshade, the landing map and image conversions |
| harfbuzzjs | Script: turns the Arabic and English logo letters into vector outlines |
| AWS Terrain Tiles (Mapzen Terrarium, SRTM) | Elevation data for the hillshade drawn under the map |
| Google Fonts via `next/font` | IBM Plex Sans, Serif and Sans Arabic, Amiri, Inter Tight, Instrument Serif |
| ATC-20 (Applied Technology Council) | The post-earthquake safety method the volunteer check is based on |
| Lebanese Building Safety Assessment form | Scene-safety, construction and actions sections added to ATC-20 |
| Node.js test runner | `npm test`: 15 unit tests, no extra packages |
| ESLint | `npm run lint` with the Next.js rules |
| Playwright | Checking the app in a real browser, and the screenshots in this README |
| GitHub CLI, Vercel CLI | Repo and deploys |
| Claude Code | AI coding assistant used throughout the build |

## Repository layout

```
src/
  app/                 pages (/, /engineer, /volunteer, login) and api/ routes
  components/
    engineer/          engineer map, tray, report form, Ask panel
    emt/               volunteer map, Near me, assessment/ (the 9-step check)
    landing/           the landing page
  lib/
    priority.ts        the ranking formula (the one place it lives)
    claude.ts          every Claude call and its output schema
    query-filter.ts    Claude's answer -> checked search filter
    atc20.ts           the safety check: checks, levels, postings
    record.ts          how a building's record becomes a map colour
supabase/migrations/   the schema, append-only triggers, server functions
scripts/               OSM import, hillshade and logo rendering, backups
tests/                 unit tests (node --test)
```

## Run it yourself

You need Node 22.18 or later (scripts and tests run TypeScript directly), a Supabase project, and optionally a Claude API key.

```bash
git clone https://github.com/CharbelMichelMoutran/zahle-on-record.git
cd zahle-on-record
npm install

# Secrets go in .env.local, which git ignores. Never put them in code.
#   SUPABASE_URL=https://<project-ref>.supabase.co
#   SUPABASE_SECRET_KEY=<server-only secret key>
#   ANTHROPIC_API_KEY=<optional; without it the app works with Claude switched off>

supabase link --project-ref <project-ref>
supabase db push            # applies supabase/migrations
npm run import:buildings    # copies central Zahle from OpenStreetMap (safe to re-run)

npm run dev                 # http://localhost:3000
npm test                    # 15 unit tests
npm run build               # production build, also type-checks
```

## Roadmap

- Measure Claude against engineers' ratings on real damage photos (bottleneck 1).
- Turn login back on and pilot with a small group of engineers in Zahle.
- Merge the two map screens into shared components.
- Browser tests against a separate test database.
- Keyboard access to buildings, and Safari and Firefox checks.

## License and credits

The **code** is under the [MIT License](LICENSE). The photos and map data below keep their own terms and aren't covered by it.

- **Map data and building outlines:** © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, under the Open Database License (ODbL).
- **Terrain:** SRTM (USGS), via Mapzen / AWS Terrain Tiles.
- **Tripoli photo** (`public/landing/tripoli.webp`): FunkMonk, CC BY 3.0, via Wikimedia Commons.
- **Damaged-building photo** (`public/landing/damaged-building.webp`): UNDP Lebanon, used with permission for this non-profit site. Not for reuse.
- **Zahle photo** (`public/landing/zahle.webp`): released for free use by Zahle.
- **Author photo** (`public/landing/author.webp`): the author's own. Not for reuse.
- **ATC-20:** Applied Technology Council. This project adapts its method and is not affiliated with or endorsed by ATC, the Order of Engineers and Architects, or the Lebanese Red Cross.
- **Libraries:** Next.js, React, Tailwind CSS, zod, motion, lenis, server-only, harfbuzzjs (MIT); Leaflet (BSD-2-Clause); `@anthropic-ai/sdk`, sharp, TypeScript (Apache-2.0); `@vercel/analytics` (MPL-2.0).
- **Fonts:** IBM Plex, Amiri, Inter Tight, Instrument Serif (SIL Open Font License).
