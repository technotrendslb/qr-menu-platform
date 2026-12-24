import {getAssetStorage} from './asset-storage.js';
import {startAssetStorageBridge} from './asset-storage-bridge.js';
import express from 'express';
import http from 'node:http';
import net from 'node:net';
import crypto from 'node:crypto';
import { Readable } from 'node:stream';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { mkdir } from 'node:fs/promises';
import { resolveTenant, resolveTenantDatabaseBackupAccess } from './tenants.js';
import { connectionOptions } from './database.js';
import { createDatabaseBackup } from './database-backup.js';
import { platformRoot, restaurantFrontend, phpRoot, uploadsRoot } from './paths.js';

const validRestaurantToken = (authorization, secret) => {
  const token = String(authorization || '').replace(/^Bearer /, '');
  const [expiry, signature] = token.split('.', 2);
  if (!/^\d+$/.test(expiry || '') || Number(expiry) < Math.floor(Date.now() / 1000) || !/^[a-f0-9]{64}$/i.test(signature || '')) return false;
  const expected = Buffer.from(crypto.createHmac('sha256', secret).update(expiry).digest('hex'));
  const supplied = Buffer.from(signature);
  return expected.length === supplied.length && crypto.timingSafeEqual(expected, supplied);
};

export async function mountRestaurants(app) {
  const external = Boolean(process.env.PHP_API_PORT);
  const secret = external ? process.env.PHP_GATEWAY_SECRET : crypto.randomBytes(48).toString('hex');
  if (!secret || secret.length < 32) throw new Error('External PHP API requires PHP_GATEWAY_SECRET with at least 32 characters');
  const storage = getAssetStorage();
  if(external && storage.driver==='r2' && !process.env.STORAGE_BRIDGE_PORT)throw new Error('External PHP with R2 requires a fixed STORAGE_BRIDGE_PORT');
  const storageBridge = await startAssetStorageBridge(storage,secret,{port:Number(process.env.STORAGE_BRIDGE_PORT||0),resolveTenant});
  const port = external ? Number(process.env.PHP_API_PORT) : await new Promise((resolve, reject) => {
    const socket = net.createServer(); socket.on('error', reject);
    socket.listen(0, '127.0.0.1', () => { const port = socket.address().port; socket.close(() => resolve(port)); });
  });
  const temporary = path.join(platformRoot, 'tmp/php-uploads');
  await mkdir(temporary, { recursive: true });
  const child = external ? null : spawn(process.env.PHP_BINARY || 'php', ['-d', 'display_errors=0', '-d', `upload_tmp_dir=${temporary}`, '-S', `127.0.0.1:${port}`, '-t', path.join(phpRoot, 'public'), path.join(phpRoot, 'public/index.php')], {
    windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'],
    env: { ...process.env, PLATFORM_GATEWAY_SECRET: secret, TENANT_ASSET_ROOT: uploadsRoot, TENANT_STORAGE_URL: storageBridge?.url || '' },
  });
  let startupError;
  child?.on('error', error => { startupError = error; });
  child?.stderr.on('data', data => {
    const message = String(data);
    if (message.includes('Restaurant asset cleanup failed') || message.includes('Fatal error') || message.includes('AI waiter request failed:')) console.error(message.trimEnd());
  });
  let started = false;
  for (let attempt = 0; attempt < 50; attempt++) {
    if (startupError) {storageBridge?.close();throw startupError;}
    if (child && child.exitCode !== null) {storageBridge?.close();throw new Error('Shared PHP API failed to start');}
    try {
      const probe = await fetch(`http://127.0.0.1:${port}/api/menu`);
      if (probe.status !== 403) throw new Error('PHP API must reject requests without the platform key');
      started = true; break;
    } catch (error) { if (error.message.includes('platform key')) { storageBridge?.close();child?.kill(); throw error; } }
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  if (!started) { storageBridge?.close();child?.kill(); throw new Error('Shared PHP API startup timed out'); }
  app.locals.closeRestaurants = () => {child?.kill();storageBridge?.close();};
  if (child) process.once('exit', () => child.kill());
  app.use('/r/:slug', async (req, res, next) => {
    try {
      const tenant = await resolveTenant(req.params.slug);
      if (!tenant) return res.status(404).json({ error: 'Restaurant not found' });
      if (tenant.status !== 'active' || tenant.expires_at < new Date().toISOString().slice(0,10)) return res.status(403).json({ error: 'Restaurant subscription is inactive' });
      if (req.path === '/') {
        if (!req.originalUrl.split('?')[0].endsWith('/')) return res.redirect(308, req.originalUrl.split('?')[0] + '/' + (req.originalUrl.includes('?') ? '?' + req.originalUrl.split('?')[1] : ''));
      }
      if (req.path.startsWith('/uploads/r2/')) {
        if(storage.driver!=='r2')return res.status(503).json({error:'Cloudflare storage is not configured'});
        try{return res.redirect(302,storage.publicUrl(tenant.slug,decodeURIComponent(req.path.slice('/uploads/'.length))));}
        catch{return res.status(404).end();}
      }
      if (req.path === '/api/backup' && req.method === 'GET') {
        const access = await resolveTenantDatabaseBackupAccess(tenant.slug);
        if (!access || !validRestaurantToken(req.headers.authorization, access.token_secret)) return res.status(401).json({ error: 'Unauthorized' });
        try {
          const dbOptions = { ...connectionOptions, user: access.db_user, password: access.db_password };
          const { filename, stream } = await createDatabaseBackup(dbOptions, access.db_name, `restaurant-${tenant.slug}`);
          res.set({
            'Content-Type': 'application/sql; charset=utf-8',
            'Content-Disposition': `attachment; filename="${filename}"`,
            'Cache-Control': 'no-store',
            'X-Content-Type-Options': 'nosniff',
          });
          stream.on('error', error => {
            console.error('Restaurant database backup failed:', error.message);
            if (!res.headersSent) res.status(500).json({ error: 'The restaurant database backup could not be created.' });
            else res.destroy(error);
          });
          return stream.pipe(res);
        } catch (error) {
          console.error('Restaurant database backup failed:', error.message);
          return res.status(500).json({ error: 'The restaurant database backup could not be created. Check the server logs.' });
        }
      }
      if (req.path.startsWith('/api/') || req.path.startsWith('/uploads/')) {
        const headers = { ...req.headers, host: `127.0.0.1:${port}`, 'x-platform-key': secret, 'x-restaurant-slug': tenant.slug, 'x-platform-client-ip': req.socket.remoteAddress || '' };
        delete headers.connection;
        const upstream = http.request({ hostname: '127.0.0.1', port, path: req.url, method: req.method, headers }, response => {
          res.status(response.statusCode);
          for (const key of ['content-type','cache-control','x-content-type-options']) if (response.headers[key]) res.setHeader(key, response.headers[key]);
          response.pipe(res);
        });
        upstream.setTimeout(120000, () => upstream.destroy(new Error('Tenant API timeout')));
        upstream.on('error', () => { if (!res.headersSent) res.status(502).json({ error: 'Restaurant API unavailable' }); else res.destroy(); });
        req.pipe(upstream);
        return;
      }
      next();
    } catch (error) { next(error); }
  }, express.static(path.join(restaurantFrontend, 'dist'), { index: 'index.html', redirect: false }), (req, res) => res.status(404).send('Not found'));
}
