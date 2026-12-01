function register(app, ctx) {
  app.get("/dom", (req, res) => {
    const { level, secure } = ctx.state(req);
    const next = String(req.query.next || "");
    const safeNext = secure && !/^https?:\/\//i.test(next) ? "/" : next;
    res.render("dom", {
      ...ctx.page(req, "dom", "Welcome widget"),
      next: safeNext,
      hints: [
        "This page has client-side sinks rather than a server-rendered reflection.",
        level === "low" ? "The fragment is passed to innerHTML." : level === "medium" ? "The Back link accepts a scheme that browsers execute." : "A message handler trusts both the sender and its HTML.",
        "For the high-level exercise, open the collector's attacker page and send an HTML string to the widget."
      ]
    });
  });
}

module.exports = { register };
