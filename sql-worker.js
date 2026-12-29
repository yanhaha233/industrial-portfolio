// One disposable SQLite database per execution. Only the simulation is copied in.
importScripts('./vendor/sql-wasm.js');

self.onmessage = async ({ data: { sql, tables } }) => {
  let db;
  try {
    const SQL = await initSqlJs({locateFile: file => './vendor/' + file});
    db = new SQL.Database();
    db.run(`CREATE TABLE tasks (task_id TEXT PRIMARY KEY, order_no TEXT, pallet_id TEXT,
                                vehicle TEXT, origin TEXT, status TEXT);
            CREATE TABLE inventory (pallet_id TEXT PRIMARY KEY, area TEXT, bin TEXT, reserved_by TEXT);
            CREATE TABLE locations (code TEXT PRIMARY KEY, locked INTEGER, pallet_id TEXT);`);
    for (const name of ['tasks', 'inventory', 'locations']) {
      const columns = Object.keys(tables[name][0]);
      const fields = columns.join(', ');
      const bindings = columns.map(() => '?').join(', ');
      for (const row of tables[name]) {
        db.run(`INSERT INTO ${name} (${fields}) VALUES (${bindings})`, columns.map(key => row[key]));
      }
    }
    db.run('PRAGMA query_only = ON');
    if (!/^\s*(SELECT|WITH)\b/i.test(sql)) throw new Error('这里练习查询，请用 SELECT 或 WITH 开头。');
    // A subquery bounds the number of rows and accepts one query at a time.
    const statement = db.prepare('SELECT * FROM (' + sql.trim().replace(/;\s*$/, '') + '\n) LIMIT 101');
    const columns = statement.getColumnNames();
    const rows = [];
    while (statement.step()) rows.push(statement.get());
    statement.free();
    self.postMessage({columns, rows});
  } catch (error) {
    self.postMessage({error: error.message});
  } finally {
    db?.close();
  }
};
