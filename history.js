import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const IN_MEMORY = ':memory:';
const RECENT_HITS = 10;
const LOCK_WAIT_MS = 1000;

const CREATE_TABLE = `
  CREATE TABLE IF NOT EXISTS answers (
    id INTEGER PRIMARY KEY,
    at TEXT,
    level TEXT,
    view TEXT,
    asked TEXT,
    result TEXT,
    ms REAL,
    wrong TEXT
  )`;

const INSERT = 'INSERT INTO answers (at, level, view, asked, result, ms, wrong) VALUES (?, ?, ?, ?, ?, ?, ?)';

const PROGRESS = `
  SELECT asked,
         AVG(ms) AS averageMs,
         AVG(json_array_length(wrong) > 0) AS wrongShare
  FROM (
    SELECT asked, ms, wrong,
           ROW_NUMBER() OVER (PARTITION BY asked ORDER BY id DESC) AS recent
    FROM answers
    WHERE level = 'notes' AND view = ? AND result = 'hit' AND ms IS NOT NULL
  )
  WHERE recent <= ${RECENT_HITS}
  GROUP BY asked`;

export function openHistory(path) {
  if (path !== IN_MEMORY) mkdirSync(dirname(path), { recursive: true });
  const database = new DatabaseSync(path);
  database.exec(`PRAGMA busy_timeout = ${LOCK_WAIT_MS}`);
  database.exec(CREATE_TABLE);
  const insert = database.prepare(INSERT);
  const select = database.prepare(PROGRESS);
  return {
    save({ at, level, view, asked, result, ms, wrong }) {
      insert.run(at, level, view, asked, result, ms, JSON.stringify(wrong));
    },
    progress: (view) => select.all(view).map(({ asked, averageMs, wrongShare }) => ({ asked, averageMs, wrongShare })),
    close() {
      database.close();
    },
  };
}
