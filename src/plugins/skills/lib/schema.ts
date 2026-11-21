export const SKILLS_MIGRATIONS: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS skills (
   name TEXT PRIMARY KEY,
   description TEXT NOT NULL,
   body TEXT NOT NULL,
   reason TEXT NOT NULL,
   session_id TEXT,
   version INTEGER NOT NULL CHECK (version >= 1),
   created_at INTEGER NOT NULL,
   updated_at INTEGER NOT NULL,
   accessed_at INTEGER,
   access_count INTEGER NOT NULL DEFAULT 0,
   related TEXT NOT NULL DEFAULT '[]'
 );
 CREATE INDEX IF NOT EXISTS skills_rank ON skills(access_count DESC, updated_at DESC, name);
 CREATE VIRTUAL TABLE IF NOT EXISTS skills_fts USING fts5(
   page UNINDEXED, name, description, body
 );
 CREATE TRIGGER IF NOT EXISTS skills_fts_insert AFTER INSERT ON skills BEGIN
   INSERT INTO skills_fts(page, name, description, body)
   VALUES (new.name, new.name, new.description, new.body);
 END;
 CREATE TRIGGER IF NOT EXISTS skills_fts_update
   AFTER UPDATE OF name, description, body ON skills BEGIN
   DELETE FROM skills_fts WHERE page = old.name;
   INSERT INTO skills_fts(page, name, description, body)
   VALUES (new.name, new.name, new.description, new.body);
 END;
 CREATE TRIGGER IF NOT EXISTS skills_fts_delete AFTER DELETE ON skills BEGIN
   DELETE FROM skills_fts WHERE page = old.name;
 END;`,

  `CREATE TABLE IF NOT EXISTS skill_revisions (
   name TEXT NOT NULL,
   version INTEGER NOT NULL,
   action TEXT NOT NULL CHECK (action IN ('write', 'replace', 'forget')),
   snapshot_json TEXT NOT NULL,
   write_reason TEXT NOT NULL,
   session_id TEXT,
   created_at INTEGER NOT NULL,
   PRIMARY KEY (name, version)
 );
 CREATE INDEX IF NOT EXISTS skill_revisions_order
   ON skill_revisions(name, version DESC);`,
];

export const SKILL_REVISION_COLUMNS = `
  r.name, r.version, r.action, r.snapshot_json, r.write_reason,
  r.session_id, r.created_at`;

export const SKILL_COLUMNS = `
  s.name, s.description, s.body, s.reason, s.session_id, s.version,
  s.created_at, s.updated_at, s.accessed_at, s.access_count, s.related`;
