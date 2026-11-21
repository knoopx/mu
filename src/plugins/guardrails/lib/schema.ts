export const GUARDRAILS_MIGRATIONS: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS guardrail_domains (
   name TEXT PRIMARY KEY,
   armed INTEGER NOT NULL DEFAULT 1 CHECK (armed IN (0, 1)),
   created_at INTEGER NOT NULL,
   updated_at INTEGER NOT NULL
 );`,
  `CREATE TABLE IF NOT EXISTS guardrail_rules (
   id TEXT NOT NULL,
   domain TEXT NOT NULL REFERENCES guardrail_domains(name) ON DELETE CASCADE,
   ordinal INTEGER NOT NULL,
   language TEXT NOT NULL,
   query TEXT NOT NULL,
   capture TEXT NOT NULL,
   message TEXT NOT NULL,
   filters_json TEXT NOT NULL,
   tools_json TEXT NOT NULL DEFAULT '[]',
   fields_json TEXT NOT NULL DEFAULT '[]',
   armed INTEGER NOT NULL DEFAULT 1 CHECK (armed IN (0, 1)),
   version INTEGER NOT NULL CHECK (version >= 1),
   write_reason TEXT NOT NULL,
   created_at INTEGER NOT NULL,
   updated_at INTEGER NOT NULL,
   deleted_at INTEGER,
   PRIMARY KEY (domain, id),
   UNIQUE (id),
   UNIQUE (domain, ordinal)
 );
 CREATE INDEX IF NOT EXISTS guardrail_rules_domain
   ON guardrail_rules(domain, ordinal, deleted_at);
 CREATE INDEX IF NOT EXISTS guardrail_rules_armed
   ON guardrail_rules(domain, armed, deleted_at);`,
  `CREATE TABLE IF NOT EXISTS guardrail_rule_revisions (
   id INTEGER PRIMARY KEY AUTOINCREMENT,
   rule_id TEXT NOT NULL REFERENCES guardrail_rules(id) ON DELETE CASCADE,
   version INTEGER NOT NULL,
   action TEXT NOT NULL CHECK (action IN ('import','create','update','arm','disarm','remove')),
   snapshot_json TEXT NOT NULL,
   write_reason TEXT NOT NULL,
   session_id TEXT,
   created_at INTEGER NOT NULL,
   UNIQUE (rule_id, version)
 );`,
  `CREATE TABLE IF NOT EXISTS guardrail_fixtures (
   id TEXT NOT NULL,
   domain TEXT NOT NULL REFERENCES guardrail_domains(name) ON DELETE CASCADE,
   ordinal INTEGER NOT NULL,
   event_type TEXT NOT NULL DEFAULT 'tool_call',
   tool TEXT NOT NULL DEFAULT 'bash',
   tool_call_id TEXT,
   input_json TEXT NOT NULL,
   context_json TEXT NOT NULL DEFAULT '{}',
   expect_block INTEGER NOT NULL CHECK (expect_block IN (0, 1)),
   reason_contains TEXT,
   note TEXT,
   version INTEGER NOT NULL CHECK (version >= 1),
   write_reason TEXT NOT NULL,
   created_at INTEGER NOT NULL,
   updated_at INTEGER NOT NULL,
   deleted_at INTEGER,
   PRIMARY KEY (domain, id),
   UNIQUE (domain, ordinal)
 );
 CREATE INDEX IF NOT EXISTS guardrail_fixtures_suite
   ON guardrail_fixtures(domain, ordinal, deleted_at);`,
  `CREATE TABLE IF NOT EXISTS guardrail_fixture_revisions (
   id INTEGER PRIMARY KEY AUTOINCREMENT,
   domain TEXT NOT NULL,
   fixture_id TEXT NOT NULL,
   version INTEGER NOT NULL,
   action TEXT NOT NULL CHECK (action IN ('import','write','delete')),
   snapshot_json TEXT NOT NULL,
   write_reason TEXT NOT NULL,
   session_id TEXT,
   created_at INTEGER NOT NULL,
   UNIQUE (domain, fixture_id, version),
   FOREIGN KEY (domain, fixture_id) REFERENCES guardrail_fixtures(domain, id) ON DELETE CASCADE
 );`,
];
