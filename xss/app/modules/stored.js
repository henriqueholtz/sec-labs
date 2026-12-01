const { escapeHtml, stored } = require("../lib/filters");

function register(app, ctx) {
  app.get("/stored", (req, res) => res.redirect("/stored/comments"));
  app.get("/stored/comments", (req, res) => {
    const { level, secure } = ctx.state(req);
    const rows = ctx.db.prepare("SELECT id, author, body, created_at FROM comments ORDER BY id DESC").all();
    const comments = rows.map((comment) => ({
      ...comment,
      authorOutput: secure ? escapeHtml(comment.author) : stored(comment.author, level),
      bodyOutput: secure ? escapeHtml(comment.body) : stored(comment.body, level)
    }));
    res.render("stored", {
      ...ctx.page(req, "stored", "Community guestbook"),
      comments,
      hints: [
        "The guestbook stores your input and shows it to every visitor.",
        `At ${level}, the filter handles some tags but leaves another HTML context active.`,
        "Try a harmless event-handler proof, then use a local collector request for the admin cookie."
      ]
    });
  });
  app.post("/stored/comments", (req, res) => {
    const author = String(req.body.author || "Anonymous").slice(0, 120);
    const body = String(req.body.body || "").slice(0, 2000);
    if (!body.trim()) return res.status(400).send("Comment cannot be empty.");
    ctx.db.prepare("INSERT INTO comments (author, body) VALUES (?, ?)").run(author, body);
    res.redirect("/stored/comments");
  });
}

module.exports = { register };
