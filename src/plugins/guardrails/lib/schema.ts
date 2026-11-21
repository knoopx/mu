/**
 * The one table guardrails keeps: which programs outside mu the person allows,
 * and which they refuse. A row is a decision about a program, or about one
 * pattern in that program's arguments, and it carries the reason the person
 * gave for it. Nothing else is stored: no domains, no rule suites, no
 * revisions, no cases.
 *
 * The table is built over an empty database once. It is never replayed and
 * never rewritten against a store that already holds tables: a store the
 * person has is theirs to change, by hand, and scratch/migrate.ts moves the
 * meaning of an old rule suite into these rows.
 */
export const GUARDRAILS_SCHEMA: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS guardrail_programs (
   program TEXT NOT NULL,
   pattern TEXT NOT NULL DEFAULT '',
   flags TEXT NOT NULL DEFAULT '',
   reversed INTEGER NOT NULL DEFAULT 0 CHECK (reversed IN (0, 1)),
   action TEXT NOT NULL CHECK (action IN ('allow', 'block')),
   scope TEXT NOT NULL CHECK (scope IN ('session', 'permanently')),
   message TEXT NOT NULL,
   query TEXT NOT NULL DEFAULT '',
   session_id TEXT,
   source TEXT NOT NULL,
   write_reason TEXT NOT NULL,
   created_at INTEGER NOT NULL,
   updated_at INTEGER NOT NULL,
   PRIMARY KEY (program, pattern)
 );`,
];
