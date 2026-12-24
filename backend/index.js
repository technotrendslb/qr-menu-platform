import "dotenv/config";
import express from "express";
import path from "node:path";
import { access } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { Readable } from 'node:stream';
import { createServer as createVite } from "vite";
import handler from "./api.js";
import { init, closeDatabase } from './database.js';
import { mountRestaurants } from './gateway.js';
import crypto from 'node:crypto';
import { finishAuthorization, startEmailWorker } from './email-service.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export async function createApp({ development = false } = {}) {
  const app = express();
  app.disable("x-powered-by");
  app.use((req,res,next)=>{res.set('Referrer-Policy','no-referrer');if(req.path==='/reset-password')res.set('Cache-Control','no-store');next();});
  await init();
  await mountRestaurants(app);
  app.use(express.json({ limit: "1mb" }));

  app.get('/api/email/oauth/callback',async(req,res)=>{
    res.set('Cache-Control','no-store');res.set('Referrer-Policy','no-referrer');
    try{await finishAuthorization(req.query,req.headers.cookie||'');res.clearCookie('gmail_oauth',{path:'/api/email/oauth'});res.redirect('/admin?email=connected');}
    catch{res.clearCookie('gmail_oauth',{path:'/api/email/oauth'});res.redirect('/admin?email=authorization_failed');}
  });
  app.use("/api", async (req, res, next) => {
    try {
      const hasBody = !["GET", "HEAD"].includes(req.method);
      const requestUrl = `http://${req.headers.host || "localhost"}/api${req.url}`;
      const response = await handler(
        new Request(requestUrl, {
          method: req.method,
          headers: {
            authorization: req.headers.authorization || "",
            "content-type": "application/json",
            "x-reset-client":crypto.createHmac('sha256',process.env.JWT_SECRET||'').update(req.socket.remoteAddress||'local').digest('hex'),
          },
          body: hasBody ? JSON.stringify(req.body || {}) : undefined,
        })
      );
      res.set('Cache-Control','no-store');
      if(response.headers.has('set-cookie'))res.setHeader('Set-Cookie',response.headers.get('set-cookie'));
      response.headers.forEach((value, key) => {
        if (key.toLowerCase() !== 'set-cookie') res.setHeader(key, value);
      });
      res.status(response.status);
      if (!response.body) return res.end();
      return Readable.fromWeb(response.body).on('error', next).pipe(res);
    } catch (error) {
      next(error);
    }
  });

  if (development) {
    app.use((await createVite({ root: path.join(root, "super-admin"), configFile: path.join(root, "super-admin/vite.config.js"), server: { middlewareMode: true }, appType: "spa" })).middlewares);
  } else {
    const clientRoot = path.resolve(root, process.env.STATIC_DIR || "super-admin/dist");
    const indexFile = path.join(clientRoot, "index.html");
    try {
      await access(indexFile);
    } catch {
      throw new Error(`Production frontend was not found at ${indexFile}. Run npm run build before starting the server.`);
    }
    app.use(express.static(clientRoot, { index: false }));
    app.get("*", (req, res, next) => {
      res.sendFile(indexFile, (error) => {
        if (error) next(error);
      });
    });
  }

  app.use((error, req, res, next) => {
    console.error("HTTP server error:", error.message);
    if (res.headersSent) return next(error);
    res.status(500).json({ error: "The server could not complete this request" });
  });
  return app;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const development = process.argv.includes("--dev") || process.env.NODE_ENV === "development";
  createApp({ development })
    .then((app) => {
      const stopEmail = startEmailWorker();
      const port = Number(process.env.PORT || 3000);
      const server = app.listen(port, () => {
        console.log(`\n  Site:   http://localhost:${port}\n  Admin:  http://localhost:${port}/admin\n`);
      });
      for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => {
        stopEmail();
        app.locals.closeRestaurants?.();
        server.close(async () => { await closeDatabase(); process.exit(0); });
      });
    })
    .catch((error) => {
      console.error(error.message);
      process.exitCode = 1;
    });
}
