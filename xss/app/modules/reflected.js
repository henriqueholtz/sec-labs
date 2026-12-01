const { escapeHtml, reflected } = require("../lib/filters");

function register(app, ctx) {
  app.get("/reflected", (req, res) => res.redirect("/reflected/search"));
  app.get("/reflected/search", (req, res) => {
    const query = String(req.query.q || "");
    const { level, secure } = ctx.state(req);
    const visibleQuery = secure || level === "high"
      ? escapeHtml(query)
      : reflected(query, level);
    const inlineQuery = secure
      ? JSON.stringify(query).replace(/</g, "\\u003c")
      : query.replace(/'/g, "\\'");
    res.render("reflected", {
      ...ctx.page(req, "reflected", "Product search"),
      query,
      visibleQuery,
      inlineQuery,
      hints: [
        "The search term is reflected in the results page.",
        level === "low" ? "The result markup is unencoded." : level === "medium" ? "The filter removes only one case-sensitive tag spelling." : "The HTML result is encoded, but the value also enters a JavaScript string.",
        "For high, test how a backslash interacts with the escaped quote."
      ]
    });
  });
}

module.exports = { register };
