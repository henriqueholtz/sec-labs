const { escapeHtml } = require("../lib/filters");

function register(app, ctx) {
  app.get("/blind", (req, res) => res.redirect("/blind/contact"));
  app.get("/blind/contact", (req, res) => res.render("blind", {
    ...ctx.page(req, "blind", "Support contact form"),
    submitted: req.query.submitted === "1",
    hints: [
      "Submitted tickets are only reviewed in the admin area.",
      "The vulnerable field changes by level; high relies on a same-origin script resource.",
      "The proof should send the fake admin_flag cookie to http://localhost:9000/c."
    ]
  }));
  app.post("/blind/contact", (req, res) => {
    ctx.db.prepare("INSERT INTO tickets (name, email, message, user_agent) VALUES (?, ?, ?, ?)")
      .run(
        String(req.body.name || "Anonymous").slice(0, 240),
        String(req.body.email || "").slice(0, 240),
        String(req.body.message || "").slice(0, 2000),
        String(req.get("user-agent") || "").slice(0, 500)
      );
    res.redirect("/blind/contact?submitted=1");
  });
  app.get("/admin/login", (req, res) => res.render("admin-login", ctx.page(req, null, "Admin login")));
  app.post("/admin/login", (req, res) => {
    if (!process.env.LAB_ADMIN_PASSWORD || req.body.password !== process.env.LAB_ADMIN_PASSWORD) {
      return res.status(401).render("admin-login", { ...ctx.page(req, null, "Admin login"), error: "Invalid lab password." });
    }
    res.cookie("lab_admin", ctx.adminToken, {
      httpOnly: true,
      sameSite: "strict",
      maxAge: 60 * 60 * 1000,
      secure: false
    });
    res.redirect("/admin/tickets");
  });
  app.get("/admin/tickets", ctx.requireAdmin, (req, res) => {
    const { level, secure } = ctx.state(req);
    const tickets = ctx.db.prepare("SELECT id, name, email, message, user_agent, created_at FROM tickets ORDER BY id DESC").all();
    const output = tickets.map((ticket) => ({
      ...ticket,
      nameOutput: secure ? escapeHtml(ticket.name) : level === "low" || level === "medium" ? ticket.name : escapeHtml(ticket.name),
      emailOutput: escapeHtml(ticket.email),
      messageOutput: secure || level !== "low" ? escapeHtml(ticket.message) : ticket.message,
      agentOutput: !secure && level === "medium" ? ticket.user_agent : escapeHtml(ticket.user_agent)
    }));
    res.render("admin-tickets", {
      ...ctx.page(req, "blind", "Admin ticket queue"),
      tickets: output,
      hints: [
        "The bot opens the ticket queue and individual ticket details.",
        level === "low" ? "The message body is rendered without encoding." : level === "medium" ? "The message is encoded, but the name and browser header are not." : "The detail page leaves email raw; scripts are restricted to same-origin resources.",
        "For high, use the JSONP endpoint as a script resource permitted by this page's CSP."
      ]
    });
  });
  app.get("/admin/tickets/:id", ctx.requireAdmin, (req, res) => {
    const { level, secure } = ctx.state(req);
    const ticket = ctx.db.prepare("SELECT * FROM tickets WHERE id = ?").get(Number(req.params.id));
    if (!ticket) return res.status(404).send("Ticket not found.");
    res.render("admin-ticket", {
      ...ctx.page(req, "blind", `Ticket #${ticket.id}`),
      ticket: {
        ...ticket,
        nameOutput: secure ? escapeHtml(ticket.name) : level === "low" || level === "medium" ? ticket.name : escapeHtml(ticket.name),
        emailOutput: secure || level !== "high" ? escapeHtml(ticket.email) : ticket.email,
        messageOutput: secure || level !== "low" ? escapeHtml(ticket.message) : ticket.message,
        agentOutput: !secure && level === "medium" ? ticket.user_agent : escapeHtml(ticket.user_agent)
      },
      hints: [
        "The admin bot visits ticket details after opening the queue.",
        level === "high" ? "The email field is the remaining raw field, while inline scripts are blocked." : "Identify the field that remains raw at this level.",
        "A script loaded from /api/jsonp is allowed by the vulnerable high-level CSP."
      ]
    });
  });
}

module.exports = { register };
