export async function initializeDiscoverySchema(database) {
  await database.run(`
    CREATE TABLE IF NOT EXISTS discovery_runs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      start_url TEXT NOT NULL,
      status TEXT NOT NULL,
      started_at TEXT NOT NULL,
      completed_at TEXT,
      error TEXT
    )
  `);

  await database.run(`
    CREATE TABLE IF NOT EXISTS discovered_pages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      run_id INTEGER NOT NULL,
      url TEXT NOT NULL,
      title TEXT,
      status_code INTEGER,
      metadata_json TEXT NOT NULL,
      discovered_at TEXT NOT NULL,
      FOREIGN KEY (run_id) REFERENCES discovery_runs(id) ON DELETE CASCADE,
      UNIQUE (run_id, url)
    )
  `);

  await database.run(`
    CREATE TABLE IF NOT EXISTS discovered_forms (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      page_id INTEGER NOT NULL,
      selector TEXT,
      action TEXT,
      method TEXT,
      name TEXT,
      fields_json TEXT NOT NULL,
      metadata_json TEXT NOT NULL,
      discovered_at TEXT NOT NULL,
      FOREIGN KEY (page_id) REFERENCES discovered_pages(id) ON DELETE CASCADE
    )
  `);

  await database.run(`
    CREATE TABLE IF NOT EXISTS discovered_buttons (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      page_id INTEGER NOT NULL,
      selector TEXT,
      text TEXT,
      type TEXT,
      tag_name TEXT,
      disabled INTEGER NOT NULL DEFAULT 0,
      metadata_json TEXT NOT NULL,
      discovered_at TEXT NOT NULL,
      FOREIGN KEY (page_id) REFERENCES discovered_pages(id) ON DELETE CASCADE
    )
  `);
}
