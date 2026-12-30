-- Content publishing: every admin change marks the site as changed; Publish rebuilds it.
CREATE TABLE cms_state (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL
);

CREATE TABLE cms_publish (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  requested_at TEXT NOT NULL,
  requested_by TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT 'admin',
  status TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'running', 'done', 'failed')),
  finished_at TEXT,
  detail TEXT NOT NULL DEFAULT ''
);
CREATE INDEX idx_cms_publish_requested ON cms_publish(requested_at);
