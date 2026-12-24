import mysql from 'mysql2/promise';
import { Readable } from 'node:stream';
import { identifier } from './database.js';

const quote = (value) => {
  if (value === null || value === undefined) return 'NULL';
  if (Buffer.isBuffer(value)) return `X'${value.toString('hex')}'`;
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : 'NULL';
  if (typeof value === 'bigint') return String(value);
  if (typeof value === 'boolean') return value ? '1' : '0';
  if (typeof value === 'object') value = JSON.stringify(value);
  return `'${String(value)
    .replaceAll('\\', '\\\\')
    .replaceAll('\0', '\\0')
    .replaceAll('\n', '\\n')
    .replaceAll('\r', '\\r')
    .replaceAll('\x1a', '\\Z')
    .replaceAll("'", "\\'")
    .replaceAll('"', '\\"')}'`;
};

const timestamp = () => new Date().toISOString().replaceAll('-', '').replaceAll(':', '').replace(/\.\d{3}Z$/, 'Z');

export async function createDatabaseBackup(options, databaseName, fileLabel) {
  const db = identifier(databaseName);
  const connection = await mysql.createConnection({
    ...options,
    database: databaseName,
    dateStrings: true,
    decimalNumbers: false,
    supportBigNumbers: true,
    bigNumberStrings: true,
  });

  try {
    await connection.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
    await connection.beginTransaction();
    const [tableRows] = await connection.query("SHOW FULL TABLES WHERE Table_type = 'BASE TABLE'");
    const tableNames = tableRows.map((row) => String(row[Object.keys(row)[0]]));
    const filename = `${fileLabel}-${timestamp()}.sql`;

    const contents = async function* () {
      let committed = false;
      try {
        yield `-- QR Menu Platform database backup\n-- Database: ${databaseName}\n-- Created: ${new Date().toISOString()}\n\n`;
        yield `SET NAMES utf8mb4;\nSET FOREIGN_KEY_CHECKS=0;\nCREATE DATABASE IF NOT EXISTS ${db} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;\nUSE ${db};\n\n`;

        for (const tableName of tableNames) {
          const table = identifier(tableName);
          const [createRows] = await connection.query(`SHOW CREATE TABLE ${table}`);
          const createSql = createRows[0]?.['Create Table'];
          if (!createSql) throw new Error(`Could not read the schema for table ${tableName}`);

          yield `-- Table ${tableName}\nDROP TABLE IF EXISTS ${table};\n${createSql};\n`;
          const stream = connection.connection.query(`SELECT * FROM ${table}`).stream({ highWaterMark: 100 });
          let batch = [], columns = [];
          for await (const row of stream) {
            if (!columns.length) columns = Object.keys(row);
            const values = columns.map((column) => quote(row[column]));
            batch.push(`(${values.join(',')})`);
            if (batch.length === 100) {
              yield `INSERT INTO ${table} (${columns.map(identifier).join(',')}) VALUES\n${batch.join(',\n')};\n`;
              batch = [];
            }
          }
          if (batch.length) {
            yield `INSERT INTO ${table} (${columns.map(identifier).join(',')}) VALUES\n${batch.join(',\n')};\n`;
          }
          yield '\n';
        }

        yield 'SET FOREIGN_KEY_CHECKS=1;\n';
        await connection.commit();
        committed = true;
      } finally {
        if (!committed) try { await connection.rollback(); } catch {}
        try { await connection.end(); } catch {}
      }
    };

    return { filename, stream: Readable.from(contents(), { objectMode: false }) };
  } catch (error) {
    try { await connection.rollback(); } catch {}
    try { await connection.end(); } catch {}
    throw error;
  }
}
