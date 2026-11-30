const { app, BrowserWindow, shell, ipcMain, nativeTheme } = require('electron');
const path = require('node:path');
const http = require('node:http');
const fs = require('node:fs');
const { spawn } = require('node:child_process');

// Determine packaging state and root directory
const isPackaged = app.isPackaged;
const resourcesDir = isPackaged ? process.resourcesPath : path.resolve(__dirname, '..');
const projectRoot = isPackaged ? process.resourcesPath : path.resolve(__dirname, '..');
const PORT = process.env.ARTASTUDIO_PORT || process.env.PORT || '4000';
const SERVER_URL = `http://127.0.0.1:${PORT}`;

let mainWindow = null;
let serverProcess = null;
let fallbackHttpServer = null;
let fallbackServerUrl = null;
let isQuitting = false;
let isDisplayingError = false;

// Force dark theme for window chrome & titlebars
nativeTheme.themeSource = 'dark';

/**
 * Escapes characters for HTML display.
 */
function escapeHtml(str) {
  if (typeof str !== 'string') return String(str || '');
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Finds the static client dist directory across known candidate locations.
 */
function getClientDistDir() {
  const candidates = [
    path.join(resourcesDir, 'dist'),
    path.join(resourcesDir, 'client', 'dist'),
    path.join(process.resourcesPath, 'dist'),
    path.join(process.resourcesPath, 'client', 'dist'),
    path.join(projectRoot, 'dist'),
    path.join(projectRoot, 'client', 'dist'),
    path.join(__dirname, '..', 'dist'),
    path.join(__dirname, '..', 'client', 'dist')
  ];

  for (const candidate of candidates) {
    if (fs.existsSync(candidate) && fs.existsSync(path.join(candidate, 'index.html'))) {
      return candidate;
    }
  }
  return null;
}

/**
 * Finds tsx cli path for compiling TypeScript on the fly if needed.
 */
function findTsxCli() {
  const candidates = [
    path.join(resourcesDir, 'node_modules', 'tsx', 'dist', 'cli.mjs'),
    path.join(projectRoot, 'node_modules', 'tsx', 'dist', 'cli.mjs'),
    path.join(__dirname, '..', 'node_modules', 'tsx', 'dist', 'cli.mjs')
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

/**
 * Checks if the ArtaStudio backend server is running and healthy.
 */
function checkServerHealth(url, timeoutMs = 1200) {
  return new Promise((resolve) => {
    const req = http.get(`${url}/api/health`, (res) => {
      resolve(res.statusCode >= 200 && res.statusCode < 400);
    });
    req.on('error', () => resolve(false));
    req.setTimeout(timeoutMs, () => {
      req.destroy();
      resolve(false);
    });
  });
}

/**
 * Starts an internal local HTTP server to serve static assets directly.
 * Ensures Vite absolute paths (/assets/...) never 404.
 */
function startStaticFallbackServer(distDir) {
  return new Promise((resolve, reject) => {
    if (fallbackServerUrl && fallbackHttpServer) {
      return resolve(fallbackServerUrl);
    }

    const mimeTypes = {
      '.html': 'text/html; charset=utf-8',
      '.js': 'text/javascript; charset=utf-8',
      '.mjs': 'text/javascript; charset=utf-8',
      '.css': 'text/css; charset=utf-8',
      '.json': 'application/json; charset=utf-8',
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.gif': 'image/gif',
      '.svg': 'image/svg+xml',
      '.ico': 'image/x-icon',
      '.woff': 'font/woff',
      '.woff2': 'font/woff2',
      '.ttf': 'font/ttf',
      '.wasm': 'application/wasm'
    };

    const server = http.createServer((req, res) => {
      try {
        const urlObj = new URL(req.url, 'http://127.0.0.1');
        let safePath = decodeURIComponent(urlObj.pathname);

        // Proxy /api requests to backend server if reachable, or return 503 JSON
        if (safePath.startsWith('/api/')) {
          const proxyReq = http.request(
            {
              hostname: '127.0.0.1',
              port: Number(PORT) || 4000,
              path: req.url,
              method: req.method,
              headers: req.headers
            },
            (proxyRes) => {
              res.writeHead(proxyRes.statusCode, proxyRes.headers);
              proxyRes.pipe(res);
            }
          );
          proxyReq.on('error', () => {
            res.writeHead(503, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'Backend server is offline in fallback mode', offline: true }));
          });
          req.pipe(proxyReq);
          return;
        }

        if (safePath === '/') {
          safePath = '/index.html';
        }

        let fullPath = path.normalize(path.join(distDir, safePath));
        if (!fullPath.startsWith(distDir)) {
          res.writeHead(403);
          res.end('Access Denied');
          return;
        }

        // SPA fallback: if file does not exist or is a directory, serve index.html
        if (!fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
          const indexHtml = path.join(distDir, 'index.html');
          if (fs.existsSync(indexHtml)) {
            fullPath = indexHtml;
          } else {
            res.writeHead(404);
            res.end('Not Found');
            return;
          }
        }

        const ext = path.extname(fullPath).toLowerCase();
        const contentType = mimeTypes[ext] || 'application/octet-stream';

        res.writeHead(200, {
          'Content-Type': contentType,
          'Cache-Control': 'no-cache',
          'Access-Control-Allow-Origin': '*'
        });

        const stream = fs.createReadStream(fullPath);
        stream.on('error', (err) => {
          if (!res.headersSent) {
            res.writeHead(500);
          }
          res.end(`Stream error: ${err.message}`);
        });
        stream.pipe(res);
      } catch (err) {
        if (!res.headersSent) {
          res.writeHead(500);
        }
        res.end(`Internal Server Error: ${err.message}`);
      }
    });

    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const port = typeof address === 'object' && address ? address.port : 4173;
      fallbackHttpServer = server;
      fallbackServerUrl = `http://127.0.0.1:${port}`;
      console.log(`[ArtaStudio Desktop] Static fallback server listening on ${fallbackServerUrl}`);
      resolve(fallbackServerUrl);
    });

    server.on('error', (err) => {
      console.error('[ArtaStudio Desktop] Static fallback server error:', err);
      reject(err);
    });
  });
}

/**
 * Starts the embedded background Node.js server if not already running.
 */
async function ensureServerRunning() {
  const isAlive = await checkServerHealth(SERVER_URL);
  if (isAlive) {
    console.log(`[ArtaStudio Desktop] Backend server already running at ${SERVER_URL}`);
    return;
  }

  console.log(`[ArtaStudio Desktop] Spawning background server on port ${PORT}...`);

  const serverBundle = [
    path.join(resourcesDir, 'dist-server', 'index.cjs'),
    path.join(projectRoot, 'dist-server', 'index.cjs'),
    path.join(__dirname, '..', 'dist-server', 'index.cjs'),
    path.join(process.resourcesPath || '', 'dist-server', 'index.cjs')
  ].find((p) => p && fs.existsSync(p));

  const serverJs = path.join(resourcesDir, 'server', 'index.js');
  const binScript = path.join(resourcesDir, 'bin', 'artastudio.js');
  const serverTs = path.join(resourcesDir, 'server', 'index.ts');
  const tsxCli = findTsxCli();

  const env = {
    ...process.env,
    PORT: String(PORT),
    ARTASTUDIO_DESKTOP: 'true'
  };

  let cmd = 'node';
  let args = [];
  let useShell = process.platform === 'win32';

  if (serverBundle) {
    // Jalankan server bundle mandiri menggunakan Electron itu sendiri (process.execPath)
    // dengan flag ELECTRON_RUN_AS_NODE=1. Ini bekerja 100% instan di Windows/Linux
    // tanpa perlu install Node.js/npm sama sekali di komputer user!
    console.log(`[ArtaStudio Desktop] Using embedded server bundle: ${serverBundle}`);
    cmd = process.execPath;
    args = [serverBundle];
    env.ELECTRON_RUN_AS_NODE = '1';
    useShell = false;
  } else if (fs.existsSync(serverJs)) {
    args = [serverJs];
  } else if (fs.existsSync(binScript)) {
    args = [binScript];
  } else if (tsxCli && fs.existsSync(serverTs)) {
    args = [tsxCli, serverTs];
  } else if (fs.existsSync(serverTs)) {
    cmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';
    args = ['tsx', serverTs];
  } else {
    console.warn('[ArtaStudio Desktop] Server entrypoint not found in resourcesDir, checking fallback paths...');
    const fallbackServerJs = path.join(projectRoot, 'server', 'index.js');
    if (fs.existsSync(fallbackServerJs)) {
      args = [fallbackServerJs];
    } else {
      console.warn('[ArtaStudio Desktop] Server entrypoint not found, skipping spawn (will rely on static fallback).');
      return;
    }
  }

  try {
    const spawnCwd = fs.existsSync(resourcesDir) ? resourcesDir : projectRoot;
    serverProcess = spawn(cmd, args, {
      cwd: spawnCwd,
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
      shell: useShell
    });

    if (serverProcess.stdout) {
      serverProcess.stdout.on('data', (chunk) => {
        const text = chunk.toString();
        process.stdout.write(`[Server] ${text}`);
      });
    }

    if (serverProcess.stderr) {
      serverProcess.stderr.on('data', (chunk) => {
        const text = chunk.toString();
        process.stderr.write(`[Server Error] ${text}`);
      });
    }

    serverProcess.on('error', (err) => {
      console.error('[ArtaStudio Desktop] Server process error:', err.message);
    });

    serverProcess.on('exit', (code, signal) => {
      console.log(`[ArtaStudio Desktop] Server process exited (code=${code}, signal=${signal})`);
      serverProcess = null;
    });
  } catch (err) {
    console.error('[ArtaStudio Desktop] Failed to launch backend server:', err);
  }
}

/**
 * Polls the backend server until live, updating the splash progress.
 */
function waitForServerLive(url, maxWaitMs = 25000, intervalMs = 400) {
  const startTime = Date.now();
  return new Promise((resolve, reject) => {
    async function poll() {
      if (isQuitting) {
        return reject(new Error('App is quitting'));
      }
      const alive = await checkServerHealth(url, 1000);
      if (alive) {
        return resolve();
      }
      const elapsedMs = Date.now() - startTime;
      if (elapsedMs >= maxWaitMs) {
        return reject(new Error(`Timeout waiting for server at ${url}`));
      }
      const elapsedSec = Math.round(elapsedMs / 1000);
      const pct = Math.min(65 + Math.round((elapsedMs / maxWaitMs) * 30), 95);
      updateSplash(`Waiting for backend server (${elapsedSec}s)...`, pct);
      setTimeout(poll, intervalMs);
    }
    poll();
  });
}

/**
 * Gracefully shuts down background server process and static fallback server.
 */
function stopServer() {
  if (fallbackHttpServer) {
    try {
      fallbackHttpServer.close();
    } catch {}
    fallbackHttpServer = null;
  }
  if (!serverProcess) return;
  console.log('[ArtaStudio Desktop] Gracefully shutting down backend server...');
  try {
    if (process.platform === 'win32') {
      spawn('taskkill', ['/pid', String(serverProcess.pid), '/T', '/F']);
    } else {
      serverProcess.kill('SIGTERM');
      const pidToKill = serverProcess.pid;
      setTimeout(() => {
        try {
          if (pidToKill) process.kill(pidToKill, 'SIGKILL');
        } catch {
          // Process already stopped
        }
      }, 2500);
    }
  } catch (err) {
    console.error('[ArtaStudio Desktop] Error stopping backend server:', err);
  }
  serverProcess = null;
}

/**
 * HTML for the dark loading splash screen with real progress bar.
 */
const SPLASH_HTML = `data:text/html;charset=utf-8,${encodeURIComponent(`
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>ArtaStudio - Starting...</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      width: 100vw;
      height: 100vh;
      background: radial-gradient(circle at 50% 30%, #1e293b 0%, #0f172a 100%);
      color: #f1f5f9;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", sans-serif;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      user-select: none;
      -webkit-app-region: drag;
      overflow: hidden;
    }
    .card {
      background: rgba(30, 41, 59, 0.7);
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      border: 1px solid rgba(148, 163, 184, 0.15);
      border-radius: 16px;
      padding: 36px 44px;
      width: 440px;
      max-width: 90vw;
      text-align: center;
      box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.5);
      -webkit-app-region: no-drag;
    }
    .logo-container {
      position: relative;
      width: 60px;
      height: 60px;
      margin: 0 auto 18px auto;
    }
    .spinner {
      position: absolute;
      inset: 0;
      border: 3px solid rgba(56, 189, 248, 0.15);
      border-top-color: #38bdf8;
      border-radius: 50%;
      animation: spin 0.9s cubic-bezier(0.4, 0, 0.2, 1) infinite;
    }
    .logo-inner {
      position: absolute;
      inset: 7px;
      background: linear-gradient(135deg, #0284c7, #6366f1);
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 4px 12px rgba(2, 132, 199, 0.3);
    }
    .logo-inner svg {
      width: 22px;
      height: 22px;
      fill: none;
      stroke: #ffffff;
      stroke-width: 2.2;
    }
    @keyframes spin {
      to { transform: rotate(360deg); }
    }
    h1 {
      font-size: 22px;
      font-weight: 700;
      letter-spacing: -0.025em;
      margin-bottom: 4px;
      background: linear-gradient(135deg, #ffffff 0%, #cbd5e1 100%);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
    }
    .subtitle {
      font-size: 13px;
      color: #94a3b8;
      margin-bottom: 22px;
    }
    .progress-bar-container {
      width: 100%;
      height: 6px;
      background: #1e293b;
      border-radius: 999px;
      overflow: hidden;
      margin-bottom: 12px;
      border: 1px solid rgba(255, 255, 255, 0.05);
    }
    .progress-bar-fill {
      width: 15%;
      height: 100%;
      background: linear-gradient(90deg, #38bdf8, #818cf8);
      border-radius: 999px;
      transition: width 0.35s cubic-bezier(0.4, 0, 0.2, 1);
    }
    .status-text {
      font-size: 13px;
      color: #cbd5e1;
      min-height: 20px;
      line-height: 1.4;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    }
    .percentage {
      font-size: 11px;
      color: #64748b;
      margin-top: 6px;
    }
  </style>
</head>
<body>
  <div class="card">
    <div class="logo-container">
      <div class="spinner"></div>
      <div class="logo-inner">
        <svg viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z"/></svg>
      </div>
    </div>
    <h1>ArtaStudio</h1>
    <div class="subtitle">AI Web Development Studio</div>
    <div class="progress-bar-container">
      <div class="progress-bar-fill" id="progressFill"></div>
    </div>
    <div class="status-text" id="statusText">Starting desktop runtime...</div>
    <div class="percentage" id="percentageText">15%</div>
  </div>
  <script>
    window.updateProgress = function(text, percent) {
      var fill = document.getElementById('progressFill');
      var status = document.getElementById('statusText');
      var pct = document.getElementById('percentageText');
      if (fill && typeof percent === 'number') {
        fill.style.width = Math.min(Math.max(percent, 0), 100) + '%';
      }
      if (status && text) {
        status.textContent = text;
      }
      if (pct && typeof percent === 'number') {
        pct.textContent = Math.round(percent) + '%';
      }
    };
  </script>
</body>
</html>
`)}`;

let currentSplashText = 'Starting desktop runtime...';
let currentSplashPercent = 15;

/**
 * Safely updates the splash screen text and progress percentage.
 */
function updateSplash(text, percent) {
  currentSplashText = text;
  currentSplashPercent = percent;
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.executeJavaScript(
      `if (typeof window.updateProgress === 'function') {
         window.updateProgress(${JSON.stringify(text)}, ${percent});
       }`
    ).catch(() => {});
  }
}

/**
 * HTML generator for the informative connection error page with retry actions.
 */
function renderErrorHtml(errorCode, errorDescription, validatedURL) {
  const safeUrl = escapeHtml(validatedURL);
  const safeDesc = escapeHtml(errorDescription);

  return `data:text/html;charset=utf-8,${encodeURIComponent(`
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>ArtaStudio - Connection Error</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      width: 100vw;
      min-height: 100vh;
      background-color: #0f172a;
      color: #f1f5f9;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 24px;
      user-select: none;
    }
    .card {
      background: #1e293b;
      border: 1px solid #334155;
      border-radius: 16px;
      max-width: 580px;
      width: 100%;
      padding: 36px 32px;
      box-shadow: 0 20px 40px rgba(0, 0, 0, 0.5);
    }
    .icon {
      width: 48px;
      height: 48px;
      border-radius: 12px;
      background: rgba(239, 68, 68, 0.15);
      border: 1px solid rgba(239, 68, 68, 0.3);
      display: flex;
      align-items: center;
      justify-content: center;
      margin-bottom: 20px;
      color: #ef4444;
    }
    .icon svg {
      width: 24px;
      height: 24px;
      stroke: currentColor;
      fill: none;
      stroke-width: 2;
    }
    h1 {
      font-size: 20px;
      font-weight: 700;
      color: #f8fafc;
      margin-bottom: 8px;
    }
    p.desc {
      font-size: 14px;
      color: #94a3b8;
      line-height: 1.5;
      margin-bottom: 20px;
    }
    .details {
      background: #0f172a;
      border: 1px solid #1e293b;
      border-radius: 8px;
      padding: 12px 16px;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 12px;
      color: #cbd5e1;
      margin-bottom: 24px;
      word-break: break-all;
    }
    .details-row {
      margin-bottom: 6px;
    }
    .details-row:last-child {
      margin-bottom: 0;
    }
    .label {
      color: #64748b;
      display: inline-block;
      width: 80px;
    }
    .actions {
      display: flex;
      gap: 12px;
      flex-wrap: wrap;
    }
    .btn {
      padding: 10px 18px;
      border-radius: 8px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
      border: none;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      text-decoration: none;
      transition: all 0.15s ease;
    }
    .btn-primary {
      background: #0284c7;
      color: #ffffff;
    }
    .btn-primary:hover {
      background: #0369a1;
    }
    .btn-secondary {
      background: #334155;
      color: #f1f5f9;
    }
    .btn-secondary:hover {
      background: #475569;
    }
    .btn-outline {
      background: transparent;
      color: #94a3b8;
      border: 1px solid #334155;
    }
    .btn-outline:hover {
      background: #1e293b;
      color: #f1f5f9;
    }
    .shortcut-hint {
      margin-top: 18px;
      font-size: 12px;
      color: #64748b;
    }
  </style>
</head>
<body>
  <div class="card">
    <div class="icon">
      <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
    </div>
    <h1>Unable to Load ArtaStudio</h1>
    <p class="desc">The application interface failed to load. The backend engine may still be starting up, or the network port may be temporarily blocked.</p>
    <div class="details">
      <div class="details-row"><span class="label">URL:</span> <span>${safeUrl}</span></div>
      <div class="details-row"><span class="label">Error:</span> <span>${errorCode} (${safeDesc})</span></div>
    </div>
    <div class="actions">
      <a href="artastudio://retry" class="btn btn-primary">Retry / Reload</a>
      <a href="artastudio://fallback" class="btn btn-secondary">Launch Static UI</a>
      <a href="artastudio://devtools" class="btn btn-outline">DevTools (F12)</a>
    </div>
    <div class="shortcut-hint">
      Shortcuts: Press <b>F12</b> or <b>Ctrl+Shift+I</b> to inspect errors. Press <b>F5</b> or <b>Ctrl+R</b> to reload.
    </div>
  </div>
</body>
</html>
`)}`;
}

/**
 * Displays the error page on mainWindow.
 */
function showErrorPage(errorCode, errorDescription, validatedURL) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    isDisplayingError = true;
    const errorUrl = renderErrorHtml(errorCode, errorDescription, validatedURL);
    mainWindow.loadURL(errorUrl).catch((err) => {
      console.error('[ArtaStudio Desktop] Failed to load error URL:', err);
    });
  }
}

/**
 * Handles the application boot sequence: checking server, spawning if needed,
 * and falling back to static file server if backend is not responsive.
 */
async function launchAppSequence() {
  updateSplash('Checking backend server status...', 25);
  const alreadyLive = await checkServerHealth(SERVER_URL, 1500);

  if (alreadyLive) {
    console.log(`[ArtaStudio Desktop] Backend server already running at ${SERVER_URL}`);
    updateSplash('Backend ready! Launching studio...', 100);
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.loadURL(SERVER_URL);
    }
    return;
  }

  updateSplash('Starting background engine...', 45);
  await ensureServerRunning();

  updateSplash('Waiting for backend server to become ready...', 65);
  try {
    await waitForServerLive(SERVER_URL, 25000, 400);
    if (mainWindow && !mainWindow.isDestroyed()) {
      updateSplash('Engine online! Launching ArtaStudio...', 100);
      mainWindow.loadURL(SERVER_URL);
    }
  } catch (err) {
    console.warn(`[ArtaStudio Desktop] Backend wait timeout: ${err.message}`);
    const clientDist = getClientDistDir();
    if (clientDist) {
      console.log(`[ArtaStudio Desktop] Loading static fallback from: ${clientDist}`);
      updateSplash('Backend offline. Loading local studio UI...', 85);
      try {
        const staticUrl = await startStaticFallbackServer(clientDist);
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.loadURL(staticUrl);
        }
      } catch (fallbackErr) {
        console.error('[ArtaStudio Desktop] Could not start static fallback server:', fallbackErr);
        showErrorPage(-102, 'Backend server timeout and static fallback failed to start', SERVER_URL);
      }
    } else {
      console.error('[ArtaStudio Desktop] Backend offline and static dist not found.');
      showErrorPage(-102, `Backend timeout at ${SERVER_URL} and no client build found`, SERVER_URL);
    }
  }
}

/**
 * Re-runs the launch sequence after user clicks Retry.
 */
async function retryLaunch() {
  isDisplayingError = false;
  updateSplash('Retrying connection to backend engine...', 20);
  await launchAppSequence();
}

/**
 * Creates the primary application window.
 */
function createMainWindow() {
  const preloadPath = fs.existsSync(path.join(__dirname, 'preload.cjs'))
    ? path.join(__dirname, 'preload.cjs')
    : path.join(resourcesDir, 'desktop', 'preload.cjs');

  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 600,
    backgroundColor: '#0f172a',
    titleBarStyle: 'default',
    titleBarOverlay: {
      color: '#0f172a',
      symbolColor: '#94a3b8',
      height: 38
    },
    title: 'ArtaStudio',
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: false
    }
  });

  // Display initial loading splash immediately
  mainWindow.loadURL(SPLASH_HTML);

  // Sync splash progress once document finishes initial render
  mainWindow.webContents.on('did-finish-load', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.executeJavaScript(
        `if (typeof window.updateProgress === 'function') {
           window.updateProgress(${JSON.stringify(currentSplashText)}, ${currentSplashPercent});
         }`
      ).catch(() => {});
    }
  });

  // Keyboard shortcut listener:
  // - F12 / Ctrl+Shift+I (DevTools)
  // - F5 / Ctrl+R (Reload)
  // - F11 / Alt+Enter (Toggle Fullscreen AppImage/Electron)
  // - Escape (Keluar dari Fullscreen Mode jika sedang aktif)
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;

    const isF12 = input.key === 'F12';
    const isDevTools = (input.control || input.meta) && input.shift && input.key.toLowerCase() === 'i';
    const isReload = (input.control || input.meta) && input.key.toLowerCase() === 'r';
    const isF5 = input.key === 'F5';
    const isF11 = input.key === 'F11';
    const isAltEnter = input.alt && input.key === 'Enter';
    const isEscape = input.key === 'Escape';

    if (isF12 || isDevTools) {
      event.preventDefault();
      if (mainWindow.webContents.isDevToolsOpened()) {
        mainWindow.webContents.closeDevTools();
      } else {
        mainWindow.webContents.openDevTools({ mode: 'detach' });
      }
    } else if (isF5 || isReload) {
      event.preventDefault();
      mainWindow.webContents.reload();
    } else if (isF11 || isAltEnter) {
      event.preventDefault();
      const currentFs = mainWindow.isFullScreen();
      mainWindow.setFullScreen(!currentFs);
      console.log(`[ArtaStudio Desktop] Toggled fullscreen via keyboard: ${!currentFs}`);
    } else if (isEscape) {
      if (mainWindow.isFullScreen()) {
        event.preventDefault();
        mainWindow.setFullScreen(false);
        console.log('[ArtaStudio Desktop] Exited fullscreen via Escape key');
      }
    }
  });

  // did-fail-load handler: Prevents blank dark screen and renders helpful UI
  mainWindow.webContents.on('did-fail-load', async (event, errorCode, errorDescription, validatedURL, isMainFrame) => {
    // Ignore aborted navigations (-3), subframe loads, or errors on our own data: URI
    if (errorCode === -3) return;
    if (typeof isMainFrame === 'boolean' && !isMainFrame) return;
    if (typeof validatedURL === 'string' && validatedURL.startsWith('data:')) return;
    if (isDisplayingError) return;

    console.error(`[ArtaStudio Desktop] Navigation did-fail-load: code=${errorCode}, desc=${errorDescription}, url=${validatedURL}`);

    // If main server failed, try automatic static fallback server before giving up
    const distDir = getClientDistDir();
    if (distDir && (!fallbackServerUrl || validatedURL !== fallbackServerUrl)) {
      try {
        console.log('[ArtaStudio Desktop] Attempting static fallback server after failed navigation...');
        updateSplash('Loading local studio UI fallback...', 85);
        const staticUrl = await startStaticFallbackServer(distDir);
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.loadURL(staticUrl);
          return;
        }
      } catch (err) {
        console.error('[ArtaStudio Desktop] Fallback server start failed:', err);
      }
    }

    showErrorPage(errorCode, errorDescription, validatedURL);
  });

  // Intercept artastudio:// action protocols from error page buttons
  mainWindow.webContents.on('will-navigate', (event, targetUrl) => {
    if (targetUrl.startsWith('artastudio://')) {
      event.preventDefault();
      const action = targetUrl.replace('artastudio://', '').split('?')[0];
      if (action === 'retry') {
        console.log('[ArtaStudio Desktop] User clicked Retry Connection');
        mainWindow.loadURL(SPLASH_HTML).then(() => {
          retryLaunch();
        });
      } else if (action === 'fallback') {
        console.log('[ArtaStudio Desktop] User clicked Launch Static UI');
        const dist = getClientDistDir();
        if (dist) {
          startStaticFallbackServer(dist).then((url) => {
            if (mainWindow && !mainWindow.isDestroyed()) {
              mainWindow.loadURL(url);
            }
          });
        }
      } else if (action === 'devtools') {
        if (mainWindow.webContents.isDevToolsOpened()) {
          mainWindow.webContents.closeDevTools();
        } else {
          mainWindow.webContents.openDevTools({ mode: 'detach' });
        }
      }
      return;
    }

    if (/^https?:\/\//i.test(targetUrl)) {
      try {
        const u = new URL(targetUrl);
        if (u.hostname !== '127.0.0.1' && u.hostname !== 'localhost') {
          event.preventDefault();
          shell.openExternal(targetUrl);
        }
      } catch {
        // Allow standard local navigation
      }
    }
  });

  // Intercept new window requests to open in native default browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) {
      try {
        const u = new URL(url);
        if (u.hostname !== '127.0.0.1' && u.hostname !== 'localhost') {
          shell.openExternal(url);
          return { action: 'deny' };
        }
      } catch {
        shell.openExternal(url);
        return { action: 'deny' };
      }
    }
    return { action: 'allow' };
  });

  mainWindow.on('enter-full-screen', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('desktop:fullscreen-changed', true);
    }
  });

  mainWindow.on('leave-full-screen', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('desktop:fullscreen-changed', false);
    }
  });

  mainWindow.on('maximize', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('desktop:maximize-changed', true);
    }
  });

  mainWindow.on('unmaximize', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('desktop:maximize-changed', false);
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  // Launch the application boot sequence
  launchAppSequence();
}

// IPC Handlers
ipcMain.on('desktop:open-external', (_event, url) => {
  if (typeof url === 'string' && /^https?:\/\//i.test(url)) {
    shell.openExternal(url);
  }
});

ipcMain.on('desktop:retry-launch', () => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.loadURL(SPLASH_HTML).then(() => {
      retryLaunch();
    });
  }
});

ipcMain.on('desktop:toggle-devtools', () => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (mainWindow.webContents.isDevToolsOpened()) {
      mainWindow.webContents.closeDevTools();
    } else {
      mainWindow.webContents.openDevTools({ mode: 'detach' });
    }
  }
});

// Window Manager IPC Handlers for AppImage / Electron
ipcMain.on('desktop:window-toggle-fullscreen', () => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    const nextState = !mainWindow.isFullScreen();
    mainWindow.setFullScreen(nextState);
    console.log(`[ArtaStudio Desktop] IPC setFullScreen: ${nextState}`);
  }
});

ipcMain.on('desktop:window-exit-fullscreen', () => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.setFullScreen(false);
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
    }
    console.log('[ArtaStudio Desktop] IPC exit-fullscreen called');
  }
});

ipcMain.on('desktop:window-restore-normal', () => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (mainWindow.isFullScreen()) {
      mainWindow.setFullScreen(false);
    }
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
    }
    mainWindow.setSize(1440, 900);
    mainWindow.center();
    console.log('[ArtaStudio Desktop] IPC restore-normal window (1440x900) called');
  }
});

ipcMain.on('desktop:window-minimize', () => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.minimize();
  }
});

ipcMain.on('desktop:window-maximize', () => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
    } else {
      mainWindow.maximize();
    }
  }
});

ipcMain.on('desktop:window-close', () => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.close();
  }
});

ipcMain.handle('desktop:window-get-state', () => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    return {
      isFullScreen: mainWindow.isFullScreen(),
      isMaximized: mainWindow.isMaximized(),
      isMinimized: mainWindow.isMinimized(),
    };
  }
  return { isFullScreen: false, isMaximized: false, isMinimized: false };
});

// Single Instance Lock
const gotSingleInstanceLock = app.requestSingleInstanceLock();

if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    createMainWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createMainWindow();
      }
    });
  });
}

// Lifecycle events
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', () => {
  isQuitting = true;
  stopServer();
});

app.on('will-quit', () => {
  stopServer();
});

process.on('SIGINT', () => {
  isQuitting = true;
  stopServer();
  process.exit(0);
});

process.on('SIGTERM', () => {
  isQuitting = true;
  stopServer();
  process.exit(0);
});

process.on('exit', () => {
  stopServer();
});
