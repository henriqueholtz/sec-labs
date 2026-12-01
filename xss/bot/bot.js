const crypto = require("node:crypto");
const { chromium } = require("playwright");

const appUrl = `http://localhost:${process.env.APP_PORT || 8080}`;
const collectorPort = process.env.COLLECTOR_PORT || 9000;
const intervalMs = Math.max(5, Number(process.env.BOT_INTERVAL || 30)) * 1000;
const internalToken = crypto.createHmac("sha256", process.env.LAB_SECRET).update("bot-internal").digest("hex");
const secret = process.env.LAB_SECRET;

if (!secret || secret.length < 24 || !process.env.LAB_ADMIN_PASSWORD) {
  throw new Error("Bot requires LAB_SECRET (24+ characters) and LAB_ADMIN_PASSWORD.");
}

function flagFor(moduleName, level) {
  const digest = crypto.createHmac("sha256", secret).update(`${moduleName}:${level}`).digest("hex").slice(0, 8);
  return `FLAG{${moduleName}-${level}-${digest}}`;
}

function challengeFor(url) {
  const parsed = new URL(url);
  const level = ["low", "medium", "high"].includes(parsed.searchParams.get("level"))
    ? parsed.searchParams.get("level")
    : "low";
  const pathname = parsed.pathname;
  const moduleName = pathname.startsWith("/stored") ? "stored"
    : pathname.startsWith("/admin") || pathname.startsWith("/blind") ? "blind"
      : pathname.startsWith("/dom") || pathname.startsWith("/attacker/") ? "dom"
        : pathname.startsWith("/attribute") ? "attribute" : "reflected";
  return { moduleName, level };
}

async function getInternal(pathname) {
  const response = await fetch(`${appUrl}${pathname}`, { headers: { "x-lab-token": internalToken } });
  if (!response.ok) throw new Error(`Internal bot request failed: ${response.status}`);
  return response.json();
}

async function visit(browser, url, challenge) {
  const parsed = new URL(url);
  if (parsed.protocol !== "http:" || parsed.hostname !== "localhost" ||
      ![String(process.env.APP_PORT || 8080), String(collectorPort)].includes(parsed.port)) {
    console.warn(`Skipping URL outside localhost lab: ${url}`);
    return;
  }
  const context = await browser.newContext();
  try {
    context.setDefaultTimeout(5000);
    const login = await context.request.post(`${appUrl}/admin/login`, {
      form: { password: process.env.LAB_ADMIN_PASSWORD },
      timeout: 5000
    });
    if (!login.ok()) throw new Error(`Admin login failed with ${login.status()}`);
    await context.addCookies([{
      name: "admin_flag",
      value: flagFor(challenge.moduleName, challenge.level),
      domain: "localhost",
      path: "/",
      httpOnly: false,
      sameSite: "Lax"
    }]);
    const page = await context.newPage();
    page.setDefaultNavigationTimeout(5000);
    page.on("pageerror", (error) => console.warn(`Page error at ${url}: ${error.message}`));
    try {
      await page.goto(url, { waitUntil: "domcontentloaded", timeout: 4500 });
      await page.waitForTimeout(300);
      console.log(`Visited ${url}`);
    } catch (error) {
      console.warn(`Visit ended at ${url}: ${error.message}`);
    }
  } finally {
    await context.close();
  }
}

async function runPass(browser) {
  for (const level of ["low", "medium", "high"]) {
    await visit(browser, `${appUrl}/stored/comments?level=${level}`, { moduleName: "stored", level });
    const tickets = await getInternal("/internal/bot/tickets");
    await visit(browser, `${appUrl}/admin/tickets?level=${level}`, { moduleName: "blind", level });
    for (const ticket of tickets) {
      await visit(browser, `${appUrl}/admin/tickets/${ticket.id}?level=${level}`, { moduleName: "blind", level });
    }
  }

  const queued = await getInternal("/internal/bot/queue");
  for (const item of queued) {
    const challenge = challengeFor(item.url);
    await visit(browser, item.url, challenge);
    const deleted = await fetch(`${appUrl}/internal/bot/queue/${item.id}`, {
      method: "DELETE",
      headers: { "x-lab-token": internalToken }
    });
    if (!deleted.ok) throw new Error(`Failed to remove completed queue item ${item.id}.`);
  }
}

async function main() {
  const browser = await chromium.launch({
    headless: true,
    args: ["--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost"]
  });
  console.log(`Admin bot online; polling every ${intervalMs / 1000}s.`);
  while (true) {
    try {
      await runPass(browser);
    } catch (error) {
      console.error("Bot pass failed:", error);
    }
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
