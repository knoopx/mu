/** The tables and indexes a new memory database is built from. They run over
 * an empty file, the first time that file is opened. Nothing here is replayed
 * against a database that already holds tables: the shape of a store the person
 * has is changed by the person, at the sqlite prompt.
 */
export const MEMORY_SCHEMA: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS memories (
   name TEXT PRIMARY KEY,
   scope TEXT NOT NULL CHECK (scope IN ('global', 'project')),
   project_id TEXT,
   summary TEXT NOT NULL,
   details TEXT NOT NULL,
   kind TEXT NOT NULL,
   tags_json TEXT NOT NULL,
   attributes_json TEXT NOT NULL DEFAULT '[]',
   links_json TEXT NOT NULL DEFAULT '[]',
   importance INTEGER NOT NULL CHECK (importance BETWEEN 0 AND 100),
   session_id TEXT,
   write_reason TEXT NOT NULL,
   version INTEGER NOT NULL CHECK (version >= 1),
   created_at INTEGER NOT NULL,
   updated_at INTEGER NOT NULL,
   last_accessed_at INTEGER,
   access_count INTEGER NOT NULL DEFAULT 0,
   CHECK ((scope = 'global' AND project_id IS NULL)
     OR (scope = 'project' AND project_id IS NOT NULL))
 );
 CREATE INDEX IF NOT EXISTS memories_catalog
   ON memories(scope, project_id, importance, updated_at);`,

  `CREATE TABLE IF NOT EXISTS memory_history (
   memory_name TEXT NOT NULL,
   version INTEGER NOT NULL CHECK (version >= 1),
   action TEXT NOT NULL CHECK (action IN ('create', 'update', 'forget')),
   snapshot_json TEXT NOT NULL,
   session_id TEXT,
   write_reason TEXT NOT NULL,
   created_at INTEGER NOT NULL,
   PRIMARY KEY (memory_name, version)
 );
 CREATE INDEX IF NOT EXISTS memory_history_name
   ON memory_history(memory_name, version DESC);`,

  `CREATE VIRTUAL TABLE IF NOT EXISTS memories_fts USING fts5(
   memory_name UNINDEXED, name, summary, details, tags
 );
 CREATE TRIGGER IF NOT EXISTS memories_fts_insert AFTER INSERT ON memories BEGIN
   INSERT INTO memories_fts(memory_name, name, summary, details, tags)
   VALUES (new.name, new.name, new.summary, new.details,
           new.tags_json || ' ' || new.attributes_json);
 END;
 CREATE TRIGGER IF NOT EXISTS memories_fts_update
   AFTER UPDATE OF name, summary, details, tags_json, attributes_json ON memories BEGIN
   DELETE FROM memories_fts WHERE memory_name = old.name;
   INSERT INTO memories_fts(memory_name, name, summary, details, tags)
   VALUES (new.name, new.name, new.summary, new.details,
           new.tags_json || ' ' || new.attributes_json);
 END;
 CREATE TRIGGER IF NOT EXISTS memories_fts_delete AFTER DELETE ON memories BEGIN
   DELETE FROM memories_fts WHERE memory_name = old.name;
 END;`,
];

export const MEMORY_COLUMNS = `
  m.name, m.scope, m.project_id, m.summary, m.details, m.kind,
  m.tags_json, m.attributes_json, m.links_json, m.importance,
  m.session_id, m.write_reason, m.version, m.created_at, m.updated_at,
  m.last_accessed_at, m.access_count`;
