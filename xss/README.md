# XSS Training Lab

> **INTENTIONALLY VULNERABLE: DO NOT DEPLOY**
>
> This is a deliberately vulnerable training application. Run it only on your own machine with Docker. It uses fake data, fake flags, and a fake admin session.

The lab has five practice modules, three filter levels per module, a Secure mode comparison, an admin browser bot, and a local callback collector. All published ports bind to `127.0.0.1`; the bot's Chromium resolver is configured to reject non-local hostnames.

## Start the lab

From this directory:

```bash
cp .env.example .env
```

In PowerShell, use `Copy-Item .env.example .env`.

Replace `LAB_SECRET` with a random string of at least 24 characters and set a private `LAB_ADMIN_PASSWORD` in `.env`. Then run:

```bash
docker compose up --build -d
```

Open [http://localhost:8080](http://localhost:8080) for the lab and [http://localhost:9000](http://localhost:9000) for the callback collector.

Useful commands:

```bash
docker compose logs -f bot
docker compose ps
docker compose down -v
```

`docker compose down -v` removes the SQLite database and collector log. The Reset button in the UI clears comments, profiles, tickets, the bot queue, and callback records without removing the volume.

## Modules

| Module | Fake feature | Injection context | Proof |
| --- | --- | --- | --- |
| Reflected | Product search | Search result HTML and high-level JavaScript string | Practice detector flag |
| Stored | Guestbook | Persistent comments viewed by the admin bot | Fake admin flag at the local collector |
| DOM-based | Welcome widget | Fragment, Back link URL, and `postMessage` | Practice detector or local collector |
| Attribute | Public profile | Input attribute and website URL | Practice detector flag |
| Blind | Support tickets | Admin queue and ticket detail fields | Fake admin flag at the local collector |

Select Low, Medium, or High in the top bar. The Secure mode toggle switches the same examples to defensive rendering. The level and secure setting persist in your browser session.

Each module includes three progressive hints and a **View code** comparison. The detector on Reflected, DOM, and Attribute pages wraps `alert`, `prompt`, and `print` as a convenient practice proof; it is not a security boundary and can be called from the browser console. Stored and Blind use the bot's fake `admin_flag` cookie instead.

### Reporting pages to the bot

Use the report box at the bottom of a lab page to queue an HTTP URL on `localhost` at the app or collector port (8080 and 9000 by default). The bot visits same-lab routes only. It rejects other hosts and the browser has a host resolver rule that prevents reaching external domains. Stored comments and Blind tickets are also reviewed periodically.

## Test suite

Start the services first, then run the Playwright checks inside the pinned browser image:

```bash
docker compose up --build -d
docker compose run --rm --no-deps bot node /tests/e2e.spec.js
```

The suite checks all 15 module/level payloads, lower-level payload rejection at higher levels, Secure mode, settings persistence, reset behavior, admin-bot capture, and external-host blocking. The live bot capture check may take up to two `BOT_INTERVAL` periods (default 30 seconds).

## Troubleshooting

- **Compose says `.env` is missing:** copy `.env.example` to `.env` from this folder.
- **A service is unhealthy:** inspect `docker compose logs app collector bot`; verify `LAB_SECRET` has 24+ characters.
- **The bot has not visited a page yet:** check `docker compose logs -f bot`. It polls on `BOT_INTERVAL` and also processes reported URLs.
- **Callbacks do not appear:** use `http://localhost` consistently (not `127.0.0.1`), confirm the collector is running, and check its dashboard. Browsers scope cookies to the hostname, not the port.
- **Port conflict:** change `APP_PORT` or `COLLECTOR_PORT` in `.env` and update the browser URLs accordingly. Compose still binds published ports to localhost.
- **Non-default collector port:** replace `9000` in the solution callback URLs with your `COLLECTOR_PORT` value.

## Safety and scope

The three containers share a private network namespace so the app and bot can reach the collector at `localhost:9000`. Only the app container publishes ports, and Docker binds those ports to loopback. The app, collector, and bot use non-root users. There are no real credentials, real user records, or external callbacks in the lab.

The attack examples in [SOLUTIONS.md](./SOLUTIONS.md) are intended only for this local Docker lab. Never submit them to systems you do not own or have explicit permission to test.
