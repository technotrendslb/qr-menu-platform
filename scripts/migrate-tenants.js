import 'dotenv/config';
import mysql from 'mysql2/promise';
import { init, q, run, connectionOptions, closeDatabase, identifier } from '../backend/database.js';
import { migrateTenant } from '../backend/tenants.js';
try {
  await init();
  for (const tenant of await q("SELECT * FROM database_registry WHERE status IN ('active','archived')")) {
    const db = await mysql.createConnection({ ...connectionOptions, database: tenant.db_name });
    try {
      identifier(tenant.db_name);
      const [[lock]] = await db.query("SELECT GET_LOCK(?,10) acquired", [`migrate:${tenant.db_name}`]);
      if (!lock.acquired) throw new Error('Could not acquire migration lock');
      const version = await migrateTenant(db, tenant.schema_version);
      await run('UPDATE database_registry SET schema_version=? WHERE customer_id=?', [version, tenant.customer_id]);
      console.log(`${tenant.db_name}: schema ${version}`);
    } finally { await db.end(); }
  }
} finally { await closeDatabase(); }
