-- Página, pipe e dash: schema inicial.
-- Times are Unix milliseconds. Phones are digits only, with the country code.
-- The CHECKs repeat the rules of worker/domain/ in SQL, so no code path can break them.

-- One person = one card, matched by phone (phone_key: Brazilian mobiles with and
-- without the 9 after the area code are the same key).
CREATE TABLE leads (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
  phone TEXT NOT NULL,
  phone_key TEXT NOT NULL UNIQUE,
  procura TEXT CHECK (procura IS NULL OR length(procura) <= 1000),
  -- Where they came from, readable (worker/domain/origin.ts), plus the raw data.
  origem TEXT NOT NULL CHECK (origem IN ('meta_ads', 'google_ads', 'instagram', 'google_organico', 'direto', 'outro')),
  utm_source TEXT,
  utm_medium TEXT,
  utm_campaign TEXT,
  utm_content TEXT,
  utm_term TEXT,
  fbclid TEXT,
  gclid TEXT,
  referrer TEXT,
  page_path TEXT,
  -- The pipe. A sale always has a value, and only a sale has one.
  stage TEXT NOT NULL CHECK (stage IN ('novo', 'em_conversa', 'vendeu', 'perdido')),
  sale_cents INTEGER CHECK (sale_cents IS NULL OR sale_cents > 0),
  notes TEXT CHECK (notes IS NULL OR length(notes) <= 5000),
  -- How many times this phone filled the page.
  submissions INTEGER NOT NULL DEFAULT 1 CHECK (submissions >= 1),
  stage_changed_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  CHECK ((stage = 'vendeu') = (sale_cents IS NOT NULL))
);

CREATE INDEX leads_created ON leads(created_at);
CREATE INDEX leads_stage ON leads(stage, stage_changed_at);

-- What happened to each card: it came in, filled the page again, changed stage, the sale value changed.
CREATE TABLE lead_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  lead_id TEXT NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('entrou', 'reenvio', 'etapa', 'valor')),
  from_stage TEXT,
  to_stage TEXT,
  sale_cents INTEGER,
  at INTEGER NOT NULL
);

CREATE INDEX lead_history_lead ON lead_history(lead_id, at);

-- One number the panel asks for every few seconds ("did anything change?"): a
-- one-row read on D1, bumped by these triggers on every change to a lead.
CREATE TABLE meta (
  key TEXT PRIMARY KEY,
  value INTEGER NOT NULL
);

INSERT INTO meta (key, value) VALUES ('version', 0);

CREATE TRIGGER leads_version_insert AFTER INSERT ON leads
BEGIN
  UPDATE meta SET value = value + 1 WHERE key = 'version';
END;

CREATE TRIGGER leads_version_update AFTER UPDATE ON leads
BEGIN
  UPDATE meta SET value = value + 1 WHERE key = 'version';
END;

CREATE TRIGGER leads_version_delete AFTER DELETE ON leads
BEGIN
  UPDATE meta SET value = value + 1 WHERE key = 'version';
END;

CREATE TABLE login_failures (
  at INTEGER NOT NULL
);

CREATE INDEX login_failures_at ON login_failures(at);

-- Capture page rate limit: one row per submission, keyed by a hash of the IP.
CREATE TABLE lead_hits (
  ip_hash TEXT NOT NULL,
  at INTEGER NOT NULL
);

CREATE INDEX lead_hits_ip ON lead_hits(ip_hash, at);
