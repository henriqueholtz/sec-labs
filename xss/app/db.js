const Database = require("better-sqlite3");

const db = new Database(process.env.DB_PATH || "/data/lab.sqlite");
db.pragma("journal_mode = WAL");
db.exec(`
  CREATE TABLE IF NOT EXISTS comments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    author TEXT NOT NULL,
    body TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS profiles (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    display_name TEXT NOT NULL,
    website TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS tickets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    message TEXT NOT NULL,
    user_agent TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS bot_queue (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    url TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
`);

function seed() {
  db.prepare(`
    INSERT OR IGNORE INTO profiles (id, display_name, website)
    VALUES (1, 'Alex Learner', 'https://example.test')
  `).run();
}

function reset() {
  const resetTables = db.transaction(() => {
    db.exec("DELETE FROM comments; DELETE FROM tickets; DELETE FROM bot_queue;");
    db.exec("DELETE FROM sqlite_sequence WHERE name IN ('comments', 'tickets', 'bot_queue');");
    db.prepare("DELETE FROM profiles").run();
    seed();
  });
  resetTables();
}

seed();

module.exports = { db, reset };
