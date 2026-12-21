-- Already applied to the modyrnpulse-members D1 database.
CREATE TABLE IF NOT EXISTS creator_applications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  creator_types TEXT,
  link TEXT,
  about TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS creator_applications_email ON creator_applications(email);
