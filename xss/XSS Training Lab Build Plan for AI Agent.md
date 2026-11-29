# XSS Training Lab: Build Plan for AI Agent

Nov 28, 2026 · @Henrique Holtz

## Goal and scope

Build **one deliberately vulnerable web app**, started with a single `docker compose up`, where a learner can practice the five main XSS classes on purpose and then compare each one with a fixed version.

**In scope (one module each):**

1. Reflected XSS
2. Stored (persistent) XSS
3. DOM-based XSS
4. Attribute and event-handler injection
5. Blind XSS

**Each module includes:** a realistic fake feature (search, comments, and so on), three difficulty levels with stronger filters at each level, a flag that proves the payload ran, hints, and a "secure" toggle that shows the correct defence.

**Safety rules the agent must follow:**

- Bind every published port to `127.0.0.1` only. Never `0.0.0.0`.
- Ship no real data or credentials and nothing that reaches the internet. All flags and the admin session are fake and created when the lab starts.
- Put a clear "INTENTIONALLY VULNERABLE: DO NOT DEPLOY" banner on every page and in the README.
- Contain the vulnerabilities inside the lab app. The bot and the collector must not be exploitable from outside the Docker network.
- Use harmless proof-of-concept payloads in docs and hints (`alert(1)`, `print()`, a request to the local collector). Include no real-world attack tooling.

## Tech stack and architecture

The lab runs as three containers: the vulnerable app, an admin bot that plays the victim, and a collector that catches the data payloads send out.

&#91;embedded content: lab architecture · 3 containers, 1 shared localhost\]

The highlighted path is the core lesson for Stored and Blind XSS: the payload runs in the admin's browser and sends the admin cookie to the collector.

| Service | Stack | Role |
| --- | --- | --- |
| app | Node.js LTS, Express, EJS, better-sqlite3 | All five vulnerable modules, the UI, flags, hints and reset |
| bot | Playwright + Chromium (headless) | The victim admin. Holds the flag cookie and visits pages on a timer and on report |
| collector | Node.js, Express | Records callbacks, shows them on a dashboard, and hosts attacker pages |

## Repository layout

The agent should create exactly this tree. Keep one file per module so each vulnerability is easy to read on its own.

```
xss-lab/
├── docker-compose.yml
├── .env.example              # LAB_SECRET, BOT_INTERVAL, ports
├── README.md                 # setup, warning banner, module list
├── SOLUTIONS.md              # spoilers: one working payload per module/level
├── app/
│   ├── Dockerfile
│   ├── package.json
│   ├── server.js             # Express bootstrap, session, level + secure toggles
│   ├── db.js                 # SQLite init + seed + reset()
│   ├── lib/
│   │   ├── filters.js        # low / medium / high sanitisers (deliberately weak)
│   │   ├── flags.js          # per-module flag generation from LAB_SECRET
│   │   └── csp.js            # CSP header per level
│   ├── modules/
│   │   ├── reflected.js
│   │   ├── stored.js
│   │   ├── dom.js
│   │   ├── attribute.js
│   │   └── blind.js
│   ├── views/                # EJS templates, one folder per module
│   └── public/
│       ├── js/dom-module.js  # client-side code with the DOM sinks
│       └── css/lab.css
├── bot/
│   ├── Dockerfile            # Playwright + Chromium
│   └── bot.js                # logs in as admin, visits queued URLs and admin pages
├── collector/
│   ├── Dockerfile
│   └── collector.js          # receives callbacks, shows them on a dashboard
└── tests/
    └── e2e.spec.js           # Playwright: every module exploitable at each level, blocked when secure
```

## Lab modules

Each module is a small fake feature with one injection point. Its behaviour changes with the global **level** (low, medium, high) and the **secure** toggle.

| Module | Fake feature | Route | Where the input lands (sink) | How the learner proves it |
| --- | --- | --- | --- | --- |
| 1. Reflected | Product search | `GET /reflected/search?q=` | Echoed in the results page: "Results for \<q>" | Detector fires, or a crafted URL reported to the admin bot leaks the admin cookie |
| 2. Stored | Guestbook / comments | `POST /stored/comments` | Comment body shown to every visitor | Admin bot reads the guestbook every 30 s, and the payload sends its cookie to the collector |
| 3. DOM-based | "Welcome" widget + embeddable widget | `GET /dom` (client-side only) | `location.hash`, `a.href`, and a `postMessage` handler in `public/js/dom-module.js` | Detector fires, or a URL / attacker page reported to the bot |
| 4. Attribute | User profile | `POST /attribute/profile` | Display name inside `<input value="…">` and website inside `<a href="…">` | Detector fires on the public profile page |
| 5. Blind | Contact support form | `POST /blind/contact` | Ticket fields shown only in `/admin/tickets` (admin only; the learner never sees it) | The only proof is a callback to the collector with the admin cookie |

### What changes at each level

Each filter is weak on purpose and has exactly one intended bypass, written down in `SOLUTIONS.md`.

| Module | Low | Medium | High |
| --- | --- | --- | --- |
| Reflected | No encoding | Removes `<script>` once, case-sensitive (bypass: nesting, mixed case, or another tag) | HTML-encoded in the body, but also placed in an inline `var q = '…'` that escapes `'` but not `\` (JS-string breakout) |
| Stored | No filtering | Removes `<script>` tags and the word `javascript:` | Allows only `b, i, a, img`, and strips `on[a-z]+=` with a case-sensitive regex that does not allow for whitespace (bypass: `ONERROR=`, `onerror =`) |
| DOM | `location.hash` into `innerHTML` | `?next=` assigned to a "Back" link's `href` when there is no `<` (bypass: `javascript:` URL) | `message` listener with no origin check writes `event.data` to `innerHTML`; the learner sends it from an attacker page hosted on the collector |
| Attribute | Display name not encoded (break out of the tag) | `<` and `>` encoded but quotes are not (bypass: `" autofocus onfocus="…`) | Quotes encoded; website `href` blocks lowercase `javascript:` only (bypass: mixed case or `&#106;avascript:`) |
| Blind | Message field rendered raw in the admin view | Message escaped, but the **name** field and the `User-Agent` header are raw | All fields escaped except **email** on the "ticket detail" page; CSP `script-src 'self'`, with a deliberately vulnerable JSONP endpoint `/api/jsonp?callback=` as the CSP bypass |

### Secure mode (the fix the learner compares against)

- **Reflected:** context-aware output encoding (`<%= %>` in EJS, and `JSON.stringify` for JS contexts).
- **Stored:** sanitise with DOMPurify (`isomorphic-dompurify`) using an allowlist, or plain encoding.
- **DOM:** `textContent` instead of `innerHTML`, an `http/https` allowlist for URLs, and a strict `event.origin` check.
- **Attribute:** attribute-context encoding plus a URL scheme allowlist.
- **Blind:** encode every field in admin views, set `HttpOnly` + `SameSite=Strict` on the admin cookie, use a nonce-based CSP, and remove JSONP.

Every module page shows a collapsible **"View code"** panel with the vulnerable and secure handlers side by side, so the learner can see the exact difference.

## Flags, hints, reset and learner UI

There are 15 challenges (5 modules × 3 levels), and each one has its own flag in the form `FLAG{<module>-<level>-<8 hex>}`, derived as an HMAC of `LAB_SECRET`.

**Two ways to prove a payload ran:**

- **Practice detector** (modules 1, 3, 4): `public/js/lab.js` wraps `alert`, `prompt` and `print`. When one is called on a module page, it posts `{module, level}` to `/api/solve` and shows the flag in a toast. It's a convenience only, and the progress page says that it can be triggered from the console.
- **Admin capture** (all modules, the only option for 2 and 5): the bot holds a cookie `admin_flag=<flag>` (not `HttpOnly` unless secure mode is on). The learner must get that value to the collector, which records it. The learner then submits it at `/progress`.

**Learner UI (top bar on every page):**

- Level selector (Low / Medium / High) and a Secure toggle, both saved in the session
- "Report URL to admin" box, which queues a URL for the bot (same-origin or collector URLs only)
- Links to each module, the collector dashboard (`http://localhost:9000`), and `/progress`
- A red "INTENTIONALLY VULNERABLE" banner

**Hints:** three per challenge, revealed one at a time. The first names the context (for example "you're inside an attribute value"), the second names the filter's weakness, and the third gives a near-complete payload.

**Progress page:** a 5 × 3 grid of solved challenges, a flag submission box, and per-module "what you learned" notes that open once a challenge is solved.

**Reset:** `POST /api/reset` (a button in the UI) wipes the comments, tickets, profiles, bot queue and collector log and re-seeds the database. `docker compose down -v` does a full reset.

## Docker setup

The three services share one network namespace, so `localhost:8080` (app) and `localhost:9000` (collector) mean the same thing to the learner's browser and to the bot. That way a single payload URL works for both.

```yaml
# docker-compose.yml (target shape; the agent fills in the details)
services:
  app:
    build: ./app
    ports:
      - "127.0.0.1:8080:8080"   # lab app
      - "127.0.0.1:9000:9000"   # collector (shares app's network)
    env_file: .env
    volumes:
      - labdata:/data           # SQLite file + collector log
    healthcheck:
      test: ["CMD", "node", "-e", "fetch('http://localhost:8080/health').then(r=>process.exit(r.ok?0:1))"]

  collector:
    build: ./collector
    network_mode: "service:app"
    volumes:
      - labdata:/data
    depends_on: [app]

  bot:
    build: ./bot
    network_mode: "service:app"
    env_file: .env
    depends_on:
      app:
        condition: service_healthy

volumes:
  labdata:
```

**Image and runtime rules:**

- **app / collector:** a Node.js LTS slim base image (for example `node:22-slim`), Express, EJS, `better-sqlite3`, and `cookie-parser`. Run as a non-root user.
- **bot:** the official Playwright image (pin the current version). Launch Chromium headless with `--host-resolver-rules="MAP * ~NOTFOUND, EXCLUDE localhost"` so the bot can't reach anything outside the lab.
- **Bot loop:** log in as admin, set the `admin_flag` cookie for the current level, then every `BOT_INTERVAL` seconds (default 30): visit `/stored/comments`, `/admin/tickets` plus each ticket detail page, and any URLs in the report queue. Spend no more than 5 s per page, and close the context after each visit.
- **Collector:** `GET|POST /c` logs the query string, body, headers and time; `/` is a live dashboard; `/attacker/` serves editable HTML pages for the postMessage challenge.

**Learner commands (put these in the README):**

```bash
cp .env.example .env
docker compose up --build -d
# open http://localhost:8080  (lab)   and  http://localhost:9000  (collector)
docker compose logs -f bot   # watch the admin bot
docker compose down -v       # full reset
```

## Build steps for the agent

Work through these in order, and don't start a milestone until the previous one's check passes.

1. **Skeleton:** create the repo tree, `docker-compose.yml`, the Dockerfiles and `.env.example`. Check: `docker compose up` starts all three services and `/health` returns 200.
2. **Core app:** Express, sessions, the level and secure toggles, the top bar, the warning banner, SQLite seeding and `/api/reset`. Check: switching level or secure mode persists across reloads.
3. **Flags and detector:** `lib/flags.js`, `/api/solve`, `/progress`, and `lab.js` with its alert/prompt/print hooks. Check: calling `alert(1)` on a module page marks that challenge as solved.
4. **Modules 1, 3, 4** (they don't need the bot): build all three levels plus secure mode for each, along with the "View code" panels and hints.
5. **Collector:** `/c` logging, the dashboard, and `/attacker/` page hosting. Check: `curl localhost:9000/c?x=1` shows up on the dashboard.
6. **Bot:** the Playwright loop, admin login, the flag cookie and the report queue. Check: a reported URL appears in `docker compose logs bot` within one interval.
7. **Modules 2 and 5** (these need the bot), including the JSONP endpoint and CSP for Blind on high.
8. **Docs:** a `README.md` covering setup, the warning, the module table, learning goals and troubleshooting, plus a `SOLUTIONS.md` with one working payload and a one-line explanation per challenge.
9. **Tests:** `tests/e2e.spec.js` (next section). Everything must pass in CI with `docker compose run`.

## Acceptance criteria

The lab is done when every box below is ticked, and the agent must show the test output as proof.

- [ ] `docker compose up --build` succeeds on a clean machine and is usable within 2 minutes
- [ ] `docker ps` shows ports only on `127.0.0.1` (none on `0.0.0.0`)
- [ ] For each of the 15 challenges, the payload in `SOLUTIONS.md` solves it (detector or collector capture)
- [ ] For each challenge, the **lower** level's payload fails at medium and high, wherever the filter is meant to stop it
- [ ] With **secure** mode on, every `SOLUTIONS.md` payload fails in all 15 challenges, and the content shows as harmless text
- [ ] Stored and Blind are captured by the bot within 2 × `BOT_INTERVAL`
- [ ] The bot can't load any external hostname (a test that requests `example.com` fails)
- [ ] `/api/reset` returns the lab to its seeded state, with an empty guestbook, tickets, queue and collector log
- [ ] Every page shows the "INTENTIONALLY VULNERABLE" banner
- [ ] `tests/e2e.spec.js` runs the three checks above (solves, fails on a higher level, blocked when secure) for all 15 challenges and passes
