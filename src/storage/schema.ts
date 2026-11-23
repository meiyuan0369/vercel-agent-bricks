export const schema = `
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
INSERT OR IGNORE INTO meta VALUES ('revision','0'), ('active','');
CREATE TABLE IF NOT EXISTS sessions (
 id TEXT PRIMARY KEY, model TEXT NOT NULL, effort TEXT, text_history_through TEXT,
 revision INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS messages (
 session_id TEXT NOT NULL REFERENCES sessions(id), id TEXT NOT NULL, position INTEGER NOT NULL,
 role TEXT NOT NULL, body_json TEXT NOT NULL, updated_at TEXT NOT NULL,
 PRIMARY KEY(session_id,id), UNIQUE(session_id,position)
);
CREATE TABLE IF NOT EXISTS runs (
 id TEXT PRIMARY KEY, session_id TEXT REFERENCES sessions(id), model TEXT, status TEXT NOT NULL,
 owner_pid INTEGER, started_at TEXT NOT NULL, ended_at TEXT, stop_reason TEXT
);
CREATE INDEX IF NOT EXISTS runs_session ON runs(session_id,started_at);
CREATE TABLE IF NOT EXISTS tool_calls (
 run_id TEXT NOT NULL REFERENCES runs(id), call_id TEXT NOT NULL, tool_name TEXT NOT NULL,
 input_json TEXT, output_json TEXT, classification TEXT, status TEXT NOT NULL,
 started_at TEXT, ended_at TEXT, duration_ms REAL,
 PRIMARY KEY(run_id,call_id)
);
CREATE TABLE IF NOT EXISTS events (
 seq INTEGER PRIMARY KEY AUTOINCREMENT, run_id TEXT NOT NULL REFERENCES runs(id),
 kind TEXT NOT NULL, at TEXT NOT NULL, body_json TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS events_run ON events(run_id,seq);
CREATE TABLE IF NOT EXISTS attachments (
 id TEXT PRIMARY KEY, relative_path TEXT NOT NULL UNIQUE, mime_type TEXT NOT NULL,
 byte_size INTEGER NOT NULL, filename TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS attachment_links (
 attachment_id TEXT NOT NULL REFERENCES attachments(id), owner_type TEXT NOT NULL,
 owner_id TEXT NOT NULL, session_id TEXT, field_path TEXT NOT NULL,
 PRIMARY KEY(attachment_id,owner_type,owner_id,field_path)
);
CREATE INDEX IF NOT EXISTS attachment_sessions ON attachment_links(session_id);
`;
