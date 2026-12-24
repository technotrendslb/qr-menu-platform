import {getAssetStorage} from './asset-storage.js';
import crypto from 'node:crypto';
import path from 'node:path';
import { readFile, mkdir, readdir, rm } from 'node:fs/promises';
import mysql from 'mysql2/promise';
import { q, run, transaction, connectionOptions, identifier } from './database.js';

import { customerEvent } from './email-service.js';
import { databaseRoot, uploadsRoot } from './paths.js';
export { uploadsRoot };

export function adminHash(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  return `pbkdf2:${salt}:${crypto.pbkdf2Sync(password, salt, 210000, 32, 'sha256').toString('hex')}`;
}
export function verifyAdminPassword(password, storedHash) {
  const [format,salt,hash]=String(storedHash||'').split(':');
  if(format!=='pbkdf2'||!/^[a-f0-9]{64}$/i.test(hash||'')||!/^[a-f0-9]{32}$/i.test(salt||''))return false;
  return crypto.timingSafeEqual(Buffer.from(hash,'hex'),crypto.pbkdf2Sync(password,salt,210000,32,'sha256'));
}
export async function migrateTenant(db, schemaVersion = 0) {
  await db.query('CREATE TABLE IF NOT EXISTS platform_migrations (name VARCHAR(255) PRIMARY KEY, checksum CHAR(64) NOT NULL, applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)');
  const directory = path.join(databaseRoot, 'migrations/restaurant');
  for (const name of (await readdir(directory)).filter(n => n.endsWith('.sql')).sort()) {
    const sql = (await readFile(path.join(directory, name), 'utf8')).replace(/^\uFEFF/, '');
    const hash = crypto.createHash('sha256').update(sql).digest('hex');
    const [rows] = await db.execute('SELECT checksum FROM platform_migrations WHERE name=?', [name]);
    if (rows.length) {
      if (rows[0].checksum !== hash) throw new Error(`Previously applied migration changed: ${name}`);
      continue;
    }
    for (const statement of sql.split(';').map(s => s.trim()).filter(Boolean)) await db.query(statement);
    await db.execute('INSERT INTO platform_migrations(name,checksum) VALUES(?,?)', [name, hash]);
    schemaVersion++;
  }
  return schemaVersion;
}
export async function provision(customer, password) {
  if (typeof password !== 'string' || password.length < 10 || password.length > 200) throw new Error('Restaurant admin password must contain 10–200 characters');
  const dbName = `qr_tenant_${customer.id}_${crypto.randomBytes(4).toString('hex')}`;
  const user = `qr_${customer.id}_${crypto.randomBytes(4).toString('hex')}`;
  const pass = crypto.randomBytes(32).toString('hex');
  const db = await mysql.createConnection(connectionOptions);
  let created = false, userCreated = false;
  try {
    await db.query(`CREATE DATABASE ${identifier(dbName)} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`); created = true;
    await db.query(`USE ${identifier(dbName)}`);
    const schema = (await readFile(path.join(databaseRoot, 'restaurant-schema.sql'), 'utf8'))
      .replace(/^CREATE DATABASE[^;]+;/mi, '').replace(/^USE[^;]+;/mi, '');
    for (const sql of schema.split(';').map(s => s.trim()).filter(Boolean)) await db.query(sql);
    const version = await migrateTenant(db);
    await db.execute("UPDATE settings SET v=? WHERE k='name'", [customer.restaurant]);
    await db.execute("UPDATE settings SET v=? WHERE k='whatsapp'", [customer.phone || '']);
    await db.query('CREATE USER ?@\'127.0.0.1\' IDENTIFIED BY ?', [user, pass]); userCreated = true;
    // MySQL database grants treat underscores as wildcards unless escaped.
    const grantName = '`' + dbName.replaceAll('_', '\\_') + '`';
    await db.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON ${grantName}.* TO ?@'127.0.0.1'`, [user]);
    await mkdir(path.join(uploadsRoot, customer.slug, 'uploads'), { recursive: true });
    await getAssetStorage().ensureRestaurant(customer.slug);
    await transaction(async connection=>{
      await connection.execute('INSERT INTO database_registry(customer_id,db_name,db_user,db_password,admin_hash,token_secret,status,schema_version) VALUES(?,?,?,?,?,?,?,?)',
        [customer.id,dbName,user,pass,adminHash(password),crypto.randomBytes(48).toString('hex'),'active',version]);
      if(customer.onboarding)await customerEvent(customer.id,'registration','registration:'+customer.id,{},connection);
      await customerEvent(customer.id,'activation','activation:'+customer.id,{},connection);
    });
  } catch (error) {
    if (userCreated) await db.query("DROP USER ?@'127.0.0.1'", [user]);
    if (created) await db.query(`DROP DATABASE ${identifier(dbName)}`);
    throw error;
  } finally { await db.end(); }
}
export async function removeTenant(customer, registry) {
  const slug = String(customer?.slug || '');
  if (!/^[a-z0-9-]{1,110}$/.test(slug)) throw new Error('Invalid restaurant storage folder');
  const root = path.resolve(uploadsRoot);
  const folder = path.resolve(root, slug);
  if (folder === root || !folder.startsWith(root + path.sep)) throw new Error('Invalid restaurant storage folder');

  await getAssetStorage().removeRestaurant(slug);
  await rm(folder, { recursive: true, force: true });

  if (!registry) return;
  if (!/^[a-zA-Z0-9_]{1,64}$/.test(String(registry.db_name || '')) || !/^[a-zA-Z0-9_]{1,32}$/.test(String(registry.db_user || ''))) {
    throw new Error('Invalid tenant database registration');
  }
  const db = await mysql.createConnection(connectionOptions);
  try {
    await db.query("DROP USER IF EXISTS ?@'127.0.0.1'", [registry.db_user]);
    await db.query(`DROP DATABASE IF EXISTS ${identifier(registry.db_name)}`);
  } finally { await db.end(); }
}
export async function resolveTenant(slug) {
  const [tenant] = await q(`SELECT c.id,c.slug,c.expires_at,r.status FROM customers c JOIN database_registry r ON r.customer_id=c.id WHERE c.slug=?`, [slug]);
  return tenant;
}

export async function resolveTenantDatabaseBackupAccess(slug) {
  const [tenant] = await q(`SELECT c.id,c.slug,c.expires_at,r.status,r.db_name,r.db_user,r.db_password,r.token_secret
    FROM customers c JOIN database_registry r ON r.customer_id=c.id WHERE c.slug=?`, [slug]);
  return tenant;
}
