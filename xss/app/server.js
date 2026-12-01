const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const express = require("express");
const session = require("express-session");
const cookieParser = require("cookie-parser");
const { db, reset } = require("./db");
const { flagFor } = require("./lib/flags");
const { setCsp } = require("./lib/csp");

const app = express();
const levels = ["low", "medium", "high"];
const modules = ["reflected", "stored", "dom", "attribute", "blind"];
const secret = process.env.LAB_SECRET;

if (!secret || secret.length < 24) {
  throw new Error("Set LAB_SECRET to a random value of at least 24 characters.");
}
if (!process.env.LAB_ADMIN_PASSWORD) {
  throw new Error("Set LAB_ADMIN_PASSWORD before starting the lab.");
}

app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));
app.disable("x-powered-by");
app.use(express.urlencoded({ extended: false, limit: "16kb" }));
app.use(express.json({ limit: "16kb" }));
app.use(cookieParser());
app.use(session({
  name: "xss_lab_session",
  secret,
  resave: false,
  saveUninitialized: true,
  cookie: { httpOnly: true, sameSite: "lax", maxAge: 24 * 60 * 60 * 1000 }
}));
app.use(express.static(path.join(__dirname, "public"), { fallthrough: true }));

const adminToken = crypto.createHmac("sha256", secret).update("admin-session").digest("hex");
const internalToken = crypto.createHmac("sha256", secret).update("bot-internal").digest("hex");

function state(req) {
  if (!levels.includes(req.session.level)) req.session.level = "low";
  if (typeof req.session.secure !== "boolean") req.session.secure = false;
  return { level: req.session.level, secure: req.session.secure };
}

app.use((req, res, next) => {
  if (levels.includes(req.query.level)) req.session.level = req.query.level;
  if (req.query.secure === "1") req.session.secure = true;
  if (req.query.secure === "0") req.session.secure = false;
  state(req);
  res.locals.level = req.session.level;
  res.locals.secure = req.session.secure;
  next();
});

const ctx = {
  db,
  adminToken,
  state,
  page(req, moduleName, title) {
    const { level, secure } = state(req);
    setCsp(req, resForPage.get(req), secure, level, moduleName);
    return {
      moduleName: moduleName || "",
      title,
      level,
      secure,
      collectorUrl: `http://localhost:${process.env.COLLECTOR_PORT || 9000}`,
      appUrl: `http://localhost:${process.env.APP_PORT || 8080}`
    };
  },
  requireAdmin(req, res, next) {
    if (req.cookies.lab_admin !== adminToken) return res.redirect("/admin/login");
    next();
  }
};

const resForPage = new WeakMap();
app.use((req, res, next) => {
  resForPage.set(req, res);
  next();
});

app.use((req, res, next) => {
  const flag = req.cookies.admin_flag;
  if (flag && req.session.secure) {
    res.cookie("admin_flag", flag, { httpOnly: true, sameSite: "strict", secure: false, path: "/" });
  }
  next();
});

app.get("/health", (req, res) => res.json({ ok: true }));

app.get("/", (req, res) => res.render("home", ctx.page(req, null, "XSS Training Lab")));

app.post("/api/settings", (req, res) => {
  req.session.level = levels.includes(req.body.level) ? req.body.level : "low";
  req.session.secure = req.body.secure === "on";
  res.redirect(req.get("referer") || "/");
});

app.post("/api/solve", (req, res) => {
  const { module: moduleName, level } = req.body || {};
  if (!modules.includes(moduleName) || !levels.includes(level)) {
    return res.status(400).json({ error: "Unknown challenge." });
  }
  const solved = new Set(req.session.solved || []);
  solved.add(`${moduleName}:${level}`);
  req.session.solved = [...solved];
  res.json({ flag: flagFor(moduleName, level), module: moduleName, level });
});

app.post("/progress", (req, res) => {
  const submitted = String(req.body.flag || "").trim();
  const match = modules.flatMap((moduleName) => levels.map((level) => ({
    moduleName,
    level,
    flag: flagFor(moduleName, level)
  }))).find((entry) => entry.flag === submitted);
  if (match) {
    const solved = new Set(req.session.solved || []);
    solved.add(`${match.moduleName}:${match.level}`);
    req.session.solved = [...solved];
  }
  res.redirect("/progress");
});

app.get("/progress", (req, res) => {
  const solved = new Set(req.session.solved || []);
  res.render("progress", {
    ...ctx.page(req, null, "Challenge progress"),
    modules,
    levels,
    solved,
    notes: {
      reflected: "Encode output for its exact HTML or JavaScript context.",
      stored: "Validate or encode persisted data every time it is rendered.",
      dom: "Prefer textContent, validate URL schemes, and verify message origins.",
      attribute: "Encode attribute values and allow only safe URL schemes.",
      blind: "Escape every admin-view field, harden cookies, and remove JSONP."
    }
  });
});

app.post("/api/report", (req, res) => {
  let url;
  try {
    url = new URL(String(req.body.url || ""));
  } catch {
    return res.status(400).json({ error: "Enter a valid lab URL." });
  }
  const appPort = String(process.env.APP_PORT || 8080);
  const collectorPort = String(process.env.COLLECTOR_PORT || 9000);
  if (url.protocol !== "http:" || url.hostname !== "localhost" ||
      ![appPort, collectorPort].includes(url.port)) {
    return res.status(400).json({ error: `The bot only accepts localhost lab URLs on ports ${appPort} and ${collectorPort}.` });
  }
  const fullUrl = `${url.origin}${url.pathname}${url.search}${url.hash}`;
  db.prepare("INSERT INTO bot_queue (url) VALUES (?)").run(fullUrl);
  res.json({ queued: true });
});

app.post("/api/reset", (req, res) => {
  reset();
  const logPath = process.env.COLLECTOR_LOG || "/data/collector.jsonl";
  fs.mkdirSync(path.dirname(logPath), { recursive: true });
  fs.writeFileSync(logPath, "");
  req.session.solved = [];
  res.json({ reset: true });
});

function requireInternal(req, res, next) {
  if (req.get("x-lab-token") !== internalToken) return res.status(403).json({ error: "Forbidden." });
  next();
}

app.get("/internal/bot/queue", requireInternal, (req, res) => {
  res.json(db.prepare("SELECT id, url FROM bot_queue ORDER BY id ASC").all());
});
app.delete("/internal/bot/queue/:id", requireInternal, (req, res) => {
  db.prepare("DELETE FROM bot_queue WHERE id = ?").run(Number(req.params.id));
  res.json({ deleted: true });
});
app.get("/internal/bot/tickets", requireInternal, (req, res) => {
  res.json(db.prepare("SELECT id FROM tickets ORDER BY id ASC").all());
});

require("./modules/reflected").register(app, ctx);
require("./modules/stored").register(app, ctx);
require("./modules/dom").register(app, ctx);
require("./modules/attribute").register(app, ctx);
require("./modules/blind").register(app, ctx);

app.get("/api/jsonp", (req, res) => {
  if (req.session.secure) return res.status(404).json({ error: "JSONP is disabled in secure mode." });
  const callback = String(req.query.callback || "");
  if (!callback || callback.length > 2000) return res.status(400).send("Missing JSONP callback.");
  res.type("application/javascript").send(`${callback}({"ok":true});`);
});

app.use((req, res) => {
  res.status(404).render("not-found", ctx.page(req, null, "Not found"));
});

app.use((error, req, res, next) => {
  console.error(error);
  if (res.headersSent) return next(error);
  res.status(500).send("The lab encountered an error. Check the app container logs.");
});

const port = Number(process.env.APP_PORT || 8080);
app.listen(port, "0.0.0.0", () => console.log(`XSS lab app listening on ${port}`));
