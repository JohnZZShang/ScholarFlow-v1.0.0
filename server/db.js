import fs from 'node:fs';
import path from 'node:path';
import { seedIfEmpty } from './seed.js';

const ROOT = path.resolve(process.cwd());
export const DATA_DIR = process.env.SCHOLARFLOW_DATA_DIR
  ? path.resolve(process.env.SCHOLARFLOW_DATA_DIR)
  : path.join(ROOT, 'data');
export const RUNS_DIR = path.join(DATA_DIR, 'runs');
export const TMP_DIR = path.join(DATA_DIR, 'tmp');
for (const dir of [DATA_DIR, RUNS_DIR, TMP_DIR]) fs.mkdirSync(dir, { recursive: true });

const DB_FILE = path.join(DATA_DIR, 'app.db');
let database;
if (process.env.SCHOLARFLOW_DB === 'sqljs') {
  const { openSqlJsDatabase } = await import('./lib/sqljs-driver.js');
  database = await openSqlJsDatabase(DB_FILE);
} else {
  const { DatabaseSync } = await import('node:sqlite');
  database = new DatabaseSync(DB_FILE);
}
export const db = database;
try {
  db.exec('PRAGMA journal_mode = WAL;');
} catch {
  /* sql.js uses an in-memory database */
}
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
CREATE TABLE IF NOT EXISTS learn_sources (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'text',
  origin TEXT,
  content TEXT NOT NULL,
  meta TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS learn_artifacts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  source_id INTEGER NOT NULL REFERENCES learn_sources(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  payload TEXT NOT NULL,
  provider TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS learn_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  source_id INTEGER NOT NULL REFERENCES learn_sources(id) ON DELETE CASCADE,
  text TEXT NOT NULL,
  coverage REAL NOT NULL,
  missing TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS cards (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  source_id INTEGER NOT NULL REFERENCES learn_sources(id) ON DELETE CASCADE,
  front TEXT NOT NULL,
  back TEXT NOT NULL,
  ease REAL NOT NULL DEFAULT 2.5,
  interval INTEGER NOT NULL DEFAULT 0,
  reps INTEGER NOT NULL DEFAULT 0,
  lapses INTEGER NOT NULL DEFAULT 0,
  due TEXT NOT NULL,
  last_grade INTEGER,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ideas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  domain TEXT,
  raw TEXT,
  structured TEXT,
  scores TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS protocols (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  idea_id INTEGER,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS datasets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  csv TEXT NOT NULL,
  rows INTEGER NOT NULL,
  columns TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  dataset_id INTEGER,
  lang TEXT NOT NULL,
  code TEXT NOT NULL,
  ok INTEGER NOT NULL,
  image TEXT,
  stdout TEXT,
  stderr TEXT,
  duration INTEGER,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS corpus (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  field TEXT NOT NULL,
  name TEXT NOT NULL,
  text TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS drafts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  field TEXT,
  section TEXT,
  text TEXT,
  metrics TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS model_profiles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  base_url TEXT NOT NULL,
  api_key TEXT NOT NULL DEFAULT '',
  model TEXT NOT NULL,
  provider TEXT NOT NULL DEFAULT 'openai',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS glossary_terms (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  source TEXT NOT NULL,
  source_lang TEXT NOT NULL DEFAULT 'zh',
  target TEXT NOT NULL,
  note TEXT,
  created_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_glossary_unique ON glossary_terms(source_lang, source);
`);

// Older databases predate multi-protocol model profiles.
const modelProfileColumns = db.prepare('PRAGMA table_info(model_profiles)').all();
if (!modelProfileColumns.some((col) => col.name === 'provider')) {
  db.exec("ALTER TABLE model_profiles ADD COLUMN provider TEXT NOT NULL DEFAULT 'openai'");
}

export const all = (sql, ...args) => db.prepare(sql).all(...args);
export const one = (sql, ...args) => db.prepare(sql).get(...args);
export const run = (sql, ...args) => db.prepare(sql).run(...args);
export const now = () => new Date().toISOString();
export const json = (value, fallback = null) => {
  try {
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
};

seedIfEmpty({ all, one, run, now });
