import mysql from 'mysql2/promise';
import { readFile } from 'node:fs/promises';

export const connectionOptions = {
  host: process.env.MYSQL_HOST || '127.0.0.1',
  port: Number(process.env.MYSQL_PORT || 3306),
  user: process.env.MYSQL_USER || 'root',
  password: process.env.MYSQL_PASSWORD || '',
  dateStrings: true, decimalNumbers: true, charset: 'utf8mb4',
};
export const masterName = process.env.MYSQL_DATABASE || 'qr_menu_master';
export function identifier(value) {
  if (!/^[a-zA-Z0-9_]+$/.test(value)) throw new Error('Invalid database identifier');
  return '`' + value + '`';
}
export const pool = mysql.createPool({ ...connectionOptions, database: masterName, connectionLimit: 5 });
export const q = async (sql, args = []) => (await pool.execute(sql, args))[0];
export const run = async (sql, args = []) => {
  const [result] = await pool.execute(sql, args);
  return { ...result, lastInsertRowid: result.insertId };
};
let ready;
export const init = () => ready ??= (async () => {
  const connection = await mysql.createConnection(connectionOptions);
  try {
    await connection.query(`CREATE DATABASE IF NOT EXISTS ${identifier(masterName)} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
    const schema = await readFile(new URL('../database/master-schema.sql', import.meta.url), 'utf8');
    for (const sql of schema.split(';').map(s => s.trim()).filter(Boolean)) await pool.query(sql);
    const [columns] = await pool.query("SHOW COLUMNS FROM customers LIKE 'menu_plan'");
    if (!columns.length) await pool.query("ALTER TABLE customers ADD COLUMN menu_plan VARCHAR(20) NOT NULL DEFAULT 'ordering'");
    const [paymentCascade] = await pool.query(
      "SELECT CONSTRAINT_NAME FROM information_schema.REFERENTIAL_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=? AND TABLE_NAME='payments' AND CONSTRAINT_NAME='fk_payments_customer'",
      [masterName]
    );
    if (!paymentCascade.length) {
      await pool.query('DELETE p FROM payments p LEFT JOIN customers c ON c.id=p.customer_id WHERE c.id IS NULL');
      await pool.query('ALTER TABLE payments ADD CONSTRAINT fk_payments_customer FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE');
    }
    const [featureColumns] = await pool.query("SHOW COLUMNS FROM menu_plans LIKE 'features'");
    if (!featureColumns.length) await pool.query("ALTER TABLE menu_plans ADD COLUMN features TEXT NULL");
  } finally { await connection.end(); }
})();
export async function transaction(fn) {
  const connection = await pool.getConnection();
  try { await connection.beginTransaction(); const result = await fn(connection); await connection.commit(); return result; }
  catch (error) { await connection.rollback(); throw error; }
  finally { connection.release(); }
}
export const closeDatabase = () => pool.end();
