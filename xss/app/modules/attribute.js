const { escapeHtml, attributeName, attributeWebsite, safeWebsite } = require("../lib/filters");

function register(app, ctx) {
  app.get("/attribute", (req, res) => {
    const { level, secure } = ctx.state(req);
    const profile = ctx.db.prepare("SELECT display_name, website FROM profiles WHERE id = 1").get();
    const name = secure ? escapeHtml(profile.display_name) : attributeName(profile.display_name, level);
    const website = secure ? escapeHtml(safeWebsite(profile.website)) : attributeWebsite(profile.website, level);
    res.render("attribute", {
      ...ctx.page(req, "attribute", "Public profile"),
      profile,
      name,
      website,
      hints: [
        "The display name is placed inside an HTML attribute.",
        level === "low" ? "The name is inserted without attribute encoding." : level === "medium" ? "Angle brackets are encoded, but quote delimiters remain." : "The URL check only recognizes one spelling of a dangerous scheme.",
        "Try an input attribute breakout, or set the profile URL to a mixed-case javascript scheme."
      ]
    });
  });
  app.post("/attribute/profile", (req, res) => {
    const displayName = String(req.body.display_name || "").slice(0, 240);
    const website = String(req.body.website || "").slice(0, 1000);
    ctx.db.prepare("UPDATE profiles SET display_name = ?, website = ? WHERE id = 1").run(displayName, website);
    res.redirect("/attribute");
  });
}

module.exports = { register };
