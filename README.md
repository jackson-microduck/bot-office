# Bot Office

A live 3D office for Jackson's bots. Each bot is a little robot in its own colors. The office only shows what the bots report. If a bot has not checked in, it sits in the lounge as idle.

There are three rooms:

- **Casual** is green.
- **Homework** is blue. Alex is the room lead.
- **Managing** is orange. Osmo sits in the glass corner office.

Small waiting benches sit in the lounge, just outside Osmo's glass office. Each room has its own short bench. A bot that needs Jackson sits with its room.

## Run it on your computer

You need [Node.js](https://nodejs.org/) 20 or newer.

```bash
git clone https://github.com/jackson-microduck/bot-office.git
cd bot-office
npm install
```

Create a file named `.env` in this folder (it is not committed):

```bash
OFFICE_PASSWORD=pick-a-long-password
REPORT_KEY=pick-a-different-long-secret
```

On a Mac you can invent the report key with:

```bash
openssl rand -hex 24
```

Then:

```bash
npm run build
npm start
```

Open `http://localhost:8787`, type the password, and you should see the office. Every bot is idle until a report arrives.

`npm run dev` starts the site with auto-reload at `http://localhost:5173` and the API on port 8787. You still need the same two environment variables.

## Deploy on Render (free)

The live site is one Node web service. Render builds the pages and runs the server. You do not need Cloudflare.

1. Make a free account at [render.com](https://render.com).
2. In the dashboard, choose **New +** → **Blueprint**.
3. Connect GitHub and pick the **jackson-microduck/bot-office** repo. Render reads `render.yaml`.
4. When it asks for environment variables, fill these in. Leave them blank in git. Render's form is the secret field.
   - `OFFICE_PASSWORD` — the password for the website.
   - `REPORT_KEY` — the secret the bots send. Use a different value from the password.
   - `DATABASE_URL` — leave empty for now. See the Neon section below if you want status to survive restarts.
5. Apply the Blueprint. The build command is `npm install && npm run build`. The start command is `npm start`.
6. Wait until the service says **Live**. Open the `onrender.com` link. Do not put the password in the link you share.

If Blueprint is confusing, you can do it by hand:

1. **New +** → **Web Service**.
2. Connect the same GitHub repo.
3. Runtime **Node**. Instance type **Free**.
4. Build command: `npm install && npm run build`
5. Start command: `npm start`
6. Add the environment variables from the table below.
7. Create the service.

Render sets `PORT` for you. Do not add a `PORT` variable. The server listens on `0.0.0.0` and that port.

Free web services sleep after about 15 minutes of no visitors. The next visit wakes them up, and the first load can take a minute. That is normal. The password page will say so if it cannot connect yet.

### Environment variables

| Name | Required | What it is |
| --- | --- | --- |
| `OFFICE_PASSWORD` | Yes | Password for the site and for reading bot status. |
| `REPORT_KEY` | Yes | Shared secret. Bots send it with each report. |
| `DATABASE_URL` | No | Neon Postgres connection string. Without it, status lives in memory and resets when the service sleeps or restarts. |
| `PORT` | Set by Render | Do not set this yourself. |

Never put these values in the repo, in a screenshot, or in the web page's code.

## Optional: Neon, so status survives sleep

Render's free service forgets memory when it sleeps. A free [Neon](https://neon.tech) database keeps the reports.

1. Create a Neon project on the free plan.
2. Copy the **pooled** connection string. It looks like `postgresql://...neon.tech/neondb?sslmode=require`.
3. In the Render service, open **Environment** and set `DATABASE_URL` to that string.
4. Save. Render restarts the service. The server creates its tables by itself.

The office still runs if `DATABASE_URL` is empty. It just forgets reports on restart.

## Install it like an app

The site is a PWA. After you log in once, the password cookie lasts 30 days, so the icon opens straight into the office.

**Chrome on a Mac:** open the site, look at the address bar, and choose **Install Bot Office** (or the install icon). It opens in its own window, full screen, with no browser tabs.

**iPhone:** open the site in Safari, tap **Share**, then **Add to Home Screen**. The icon opens full screen. Use the office with one finger to look around, pinch to zoom, and tap a robot for its card.

## What you see

- The whole building fits on screen. It floats on a dark background, with short walls, white desks, and a lounge.
- Working bots walk to their desks. A green circle sits on the name tag.
- Idle bots sit in the lounge. They do not bounce. Their circle is a clear ring.
- **Waiting on you** turns the circle red and sits the bot on its room's short bench.
- **Error** is a red circle with an exclamation mark, at the bot's desk.
- **Done** with a handoff sends the bot across the office carrying an envelope to the other bot's desk.
- Hover a bot (or tap it) for the full name, status, task, and last message. The little name tag stays short until then.
- The right-hand list shows the team and the activity feed. On a phone, **List view** opens that list.
- **Day**, **Evening**, **Night**, and **Now** change the light. **Now** follows Los Angeles time. **Rotate** slowly turns the camera. **Fixed** holds it still.
- **Reset view** frames the whole building again. **Clean view** zooms out and shows the room names.
- A working report goes **stale after 10 minutes** if the bot never checks in again. The bot leaves the desk. Waiting and errors stay until a new report.
- A warning shows up only if the feed cannot be reached, or goes quiet, for **45 minutes**. Idle bots are normal and do not trigger that warning.
- The usage board on the Casual wall says **No data yet** until a usage report arrives. The header shows the same number, and only a real report fills it in.
- **Simulate work** plays a fake day in your browser only. A **SIMULATED** label stays on screen. It does not write to the server. Opening `?simulate=1` starts it after you log in.

## Reporting rule

Paste this into each bot's instructions. Replace the URL and the key. Keep the key secret.

```text
Bot Office reporting rule:
Report to Jackson's Bot Office when you start work, hit a milestone, need Jackson before you can continue, hit an error, finish, or go idle. Never invent a status. Never include private details, passwords, or long notes. One short line only.

Your name must match the office roster, for example "Osmo · Bot Manager", "JJ😂", "Desky🏢", or "Math".

Set these in your environment, not in the chat:
OFFICE_URL=https://YOUR-SERVICE.onrender.com
REPORT_KEY=YOUR_REPORT_KEY

Then run:

curl -sS -X POST "$OFFICE_URL/api/report" \
  -H "Authorization: Bearer $REPORT_KEY" \
  -H "Content-Type: application/json" \
  -d '{"bot":"YOUR NAME","status":"started","text":"short text"}'

Status is one of: started, milestone, waiting, error, done, idle.
- started: you began working
- milestone: an update while you are still working
- waiting: you need Jackson before you can continue
- error: something blocked you
- done: you finished
- idle: you have nothing to do

If you finish and hand the work to another bot, send status "done" and handoff_to set to their name:
{"bot":"YOUR NAME","status":"done","text":"short text","handoff_to":"OTHER BOT"}

When you know the weekly usage left, send:
curl -sS -X POST "$OFFICE_URL/api/usage" \
  -H "Authorization: Bearer $REPORT_KEY" \
  -H "Content-Type: application/json" \
  -d '{"percent_left":70,"resets_at":"2026-12-21T06:00:00Z"}'
percent_left is how much of the week is left, from 0 to 100. resets_at is when it resets, as an ISO date time.
```

There is also `scripts/report.sh` if the bot has this repo and `curl` plus `python3`:

```bash
export OFFICE_URL="https://YOUR-SERVICE.onrender.com"
export REPORT_KEY="YOUR_REPORT_KEY"
./scripts/report.sh "Math" started "Practice problems"
./scripts/report.sh "Math" done "Finished the set" "English"
./scripts/report.sh --usage 70 "2026-12-21T06:00:00Z"
```

The API:

- `POST /api/report` with header `Authorization: Bearer <REPORT_KEY>` and JSON `{ "bot", "status", "text", "handoff_to"? }`. `status` is `started`, `milestone`, `waiting`, `error`, `done`, or `idle`.
- `POST /api/usage` with the same header and JSON `{ "percent_left", "resets_at" }`.

## Change the team

Edit `shared/team.js` only.

- `shape` is the avatar silhouette: `tablet`, `sparkle`, `clover`, `star`, `pumpkin`, `teardrop`, `house`, `cloud`, `hex`, `wedge`, `flower`, `square`, or `roundedSquare`.
- `color` is the avatar's main color: `green`, `black`, `violet`, `orange`, `brown`, `yellow`, `blue`, `cyan`, `gray`, or `placeholder`.
- Bots without a real icon yet use `shape: 'roundedSquare'` and `color: 'placeholder'` (light gray). Change those two fields when you have the icon.
- `room` is `casual`, `homework`, or `managing`.
- `lead: true` is the overall lead (glass office). That is Osmo.
- `roomLead: true` is Alex, the Homework lead.

Desk order follows the order of the bots in that room. Rebuild and redeploy after you edit the file.

## Tests

```bash
npm test
```

That checks the password gate, the report key, stale status, the bench sections, and that robots can path to the bench.
