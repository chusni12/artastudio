const { app, BrowserWindow, shell, ipcMain, nativeTheme } = require('electron');
const path = require('node:path');
const http = require('node:http');
const fs = require('node:fs');
const { spawn } = require('node:child_process');

// Determine root directory of ArtaStudio
const projectRoot = path.resolve(__dirname, '..');
const PORT = process.env.ARTASTUDIO_PORT || process.env.PORT || '4000';
const SERVER_URL = `http://127.0.0.1:${PORT}`;

let mainWindow = null;
let serverProcess = null;
let isQuitting = false;

// Force dark theme for window chrome & titlebars
nativeTheme.themeSource = 'dark';

/**
 * Checks if the ArtaStudio backend server is already running and healthy.
 */
function checkServerHealth(url, timeoutMs = 1200) {
  return new Promise((resolve) => {
    const req = http.get(`${url}/api/health`, (res) => {
      resolve(res.statusCode === 200);
    });
    req.on('error', () => resolve(false));
    req.setTimeout(timeoutMs, () => {
      req.destroy();
      resolve(false);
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

  const serverJs = path.join(projectRoot, 'server', 'index.js');
  const binScript = path.join(projectRoot, 'bin', 'artastudio.js');
  const serverTs = path.join(projectRoot, 'server', 'index.ts');
  const tsxCli = path.join(projectRoot, 'node_modules', 'tsx', 'dist', 'cli.mjs');

  const env = {
    ...process.env,
    PORT: String(PORT),
    ARTASTUDIO_DESKTOP: 'true'
  };

  let cmd = 'node';
  let args = [];

  if (fs.existsSync(serverJs)) {
    args = [serverJs];
  } else if (fs.existsSync(binScript)) {
    args = [binScript];
  } else if (fs.existsSync(tsxCli) && fs.existsSync(serverTs)) {
    args = [tsxCli, serverTs];
  } else if (fs.existsSync(serverTs)) {
    cmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';
    args = ['tsx', serverTs];
  } else {
    console.warn('[ArtaStudio Desktop] Could not find server entrypoint, attempting node server/index.js');
    args = [path.join(projectRoot, 'server', 'index.js')];
  }

  try {
    serverProcess = spawn(cmd, args, {
      cwd: projectRoot,
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
      shell: process.platform === 'win32'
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
      console.error('[ArtaStudio Desktop] Server process error:', err);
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
 * Polls the backend server until live, then resolves.
 */
function waitForServerLive(url, maxWaitMs = 35000, intervalMs = 400) {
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
      if (Date.now() - startTime >= maxWaitMs) {
        return reject(new Error(`Timeout waiting for server at ${url}`));
      }
      setTimeout(poll, intervalMs);
    }
    poll();
  });
}

/**
 * Gracefully shuts down the background server process.
 */
function stopServer() {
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
 * HTML for the initial dark loading splash screen.
 */
const SPLASH_HTML = `data:text/html;charset=utf-8,${encodeURIComponent(`
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>ArtaStudio</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 0;
      width: 100vw;
      height: 100vh;
      background-color: #0f172a;
      color: #f1f5f9;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      user-select: none;
      -webkit-app-region: drag;
    }
    .container {
      text-align: center;
      -webkit-app-region: no-drag;
    }
    .spinner {
      width: 48px;
      height: 48px;
      margin: 0 auto 24px auto;
      border: 4px solid #1e293b;
      border-top-color: #38bdf8;
      border-radius: 50%;
      animation: spin 0.8s cubic-bezier(0.4, 0, 0.2, 1) infinite;
    }
    @keyframes spin {
      to { transform: rotate(360deg); }
    }
    h1 {
      font-size: 22px;
      font-weight: 700;
      letter-spacing: -0.025em;
      margin: 0 0 8px 0;
      background: linear-gradient(135deg, #f8fafc 0%, #94a3b8 100%);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
    }
    p {
      font-size: 13px;
      color: #64748b;
      margin: 0;
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="spinner"></div>
    <h1>ArtaStudio</h1>
    <p>Starting background engine & UI...</p>
  </div>
</body>
</html>
`)}`;

/**
 * Creates the primary application window.
 */
function createMainWindow() {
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
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false
    }
  });

  // Display initial loading splash immediately
  mainWindow.loadURL(SPLASH_HTML);

  // Intercept new window requests to open in native default browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) {
      shell.openExternal(url);
      return { action: 'deny' };
    }
    return { action: 'allow' };
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  // Ensure server is started and load local studio URL once live
  ensureServerRunning().then(() => {
    waitForServerLive(SERVER_URL)
      .then(() => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          console.log(`[ArtaStudio Desktop] Server live. Loading ${SERVER_URL}`);
          mainWindow.loadURL(SERVER_URL);
        }
      })
      .catch((err) => {
        console.warn(`[ArtaStudio Desktop] Server wait warning: ${err.message}`);
        // Fallback: Check if static client build exists directly
        const clientDist = path.join(projectRoot, 'client', 'dist', 'index.html');
        if (mainWindow && !mainWindow.isDestroyed()) {
          if (fs.existsSync(clientDist)) {
            console.log(`[ArtaStudio Desktop] Loading static fallback: ${clientDist}`);
            mainWindow.loadFile(clientDist);
          } else {
            mainWindow.loadURL(SERVER_URL);
          }
        }
      });
  });
}

// Handle external links requested through IPC bridge
ipcMain.on('desktop:open-external', (_event, url) => {
  if (typeof url === 'string' && /^https?:\/\//i.test(url)) {
    shell.openExternal(url);
  }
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
