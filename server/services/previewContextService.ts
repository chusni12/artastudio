/**
 * Preview Context Resolver (dinamis, tanpa hardcode port/perintah).
 *
 * Sumber nilai, semuanya dibaca dari kenyataan proyek:
 *  - package.json  -> script start (`dev` / `start`) & flag port bawaan
 *  - config file   -> vite.config / next.config / app.config / .env
 *  - processManager-> dev server yang dijalankan lewat ArtaStudio
 *  - scan proses   -> pid yang listen di port X memiliki cwd di dalam proyek
 *                     (mendeteksi server yang dijalankan manual dari terminal)
 *
 * Port bersifat privat per proyek: port bawaan yang sudah diklaim proyek lain
 * digeser deterministik ke port bebas terdekat agar dua proyek tidak pernah
 * berbagi port yang sama.
 */
import fs from 'fs';
import path from 'path';
import http from 'http';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { processManager } from './processManager';
import {
  loadProjectPackageJson,
  findConfigFiles,
  detectFramework,
  detectDevPort,
  isPortActive,
} from './workspaceService';

const execFileAsync = promisify(execFile);

export type PreviewStatus = 'running' | 'starting' | 'idle';

export interface PreviewContext {
  projectName: string;
  projectPath: string;
  framework: string;
  port: number | null;
  url: string | null;
  status: PreviewStatus;
  /** Perintah start sesuai script package.json proyek (mis. `npm run dev`). */
  startCommand: string;
  /** Perintah yang dijamin listen di `port` (flag mengikuti framework proyek). */
  portCommand: string;
  /** Dari mana port berasal. */
  portSource: 'running-process' | 'project-config' | 'fallback';
}

interface ProjectAnalysis {
  path: string;
  framework: string;
  scripts: Record<string, string>;
  preferredPort: number | null;
  startCommand: string;
  portCommand: string;
}

const CONTEXT_CACHE_TTL_MS = 15_000;
const SIBLING_CACHE_TTL_MS = 60_000;
const ACTIVE_SCAN_TTL_MS = 8_000;
const MAX_PORT_PROBE = 300;

const analysisCache = new Map<string, { at: number; value: ProjectAnalysis }>();
const siblingCache = new Map<string, { at: number; value: Map<string, ProjectAnalysis> }>();
let activePortCache: { at: number; value: Map<string, number[]> } | null = null;

/**
 * Susun perintah start server dari script package.json + framework proyek.
 * Flag port hanya ditambahkan jika script bawaan proyek belum mengikat port.
 */
function buildCommands(
  scripts: Record<string, string>,
  framework: string,
  port: number | null
): { startCommand: string; portCommand: string } {
  const devScript = typeof scripts.dev === 'string' ? scripts.dev : '';
  const startScript = typeof scripts.start === 'string' ? scripts.start : '';

  const startCommand = devScript.trim() ? 'npm run dev' : startScript.trim() ? 'npm start' : 'npm run dev';
  if (!port) return { startCommand, portCommand: startCommand };

  const body = devScript || startScript;
  // Script proyek sudah mengikat port sendiri (--port 5199 / -p 3000 / PORT=5199)
  if (/(?:--port[=\s]|-p\s+\d|port[=\s]\d)/i.test(body)) {
    return { startCommand, portCommand: startCommand };
  }

  const fw = framework.toLowerCase();
  if (fw.includes('next')) return { startCommand, portCommand: `${startCommand} -- -p ${port}` };
  if (
    fw.includes('vite') ||
    fw.includes('react') ||
    fw.includes('svelte') ||
    fw.includes('vue') ||
    fw.includes('tanstack')
  ) {
    return { startCommand, portCommand: `${startCommand} -- --port ${port}` };
  }
  return { startCommand, portCommand: `PORT=${port} ${startCommand}` };
}

/** Baca package.json + config proyek sekali, lalu cache 15 detik. */
async function analyzeProject(projectPath: string): Promise<ProjectAnalysis> {
  const key = path.resolve(projectPath);
  const hit = analysisCache.get(key);
  if (hit && Date.now() - hit.at < CONTEXT_CACHE_TTL_MS) return hit.value;

  const { packageJson } = await loadProjectPackageJson(key);
  const scripts = packageJson?.scripts || {};
  const configFiles = await findConfigFiles(key);
  const framework = detectFramework(
    packageJson?.dependencies || {},
    packageJson?.devDependencies || {},
    configFiles,
    scripts
  );
  const { devPort } = await detectDevPort(key, packageJson, framework, configFiles);
  const { startCommand, portCommand } = buildCommands(scripts, framework, devPort ?? null);

  const value: ProjectAnalysis = {
    path: key,
    framework,
    scripts,
    preferredPort: devPort ?? null,
    startCommand,
    portCommand,
  };
  analysisCache.set(key, { at: Date.now(), value });
  return value;
}

/** Root workspace yang dianggap "satu angkatan" proyek ini. */
function siblingRoots(projectPath: string): string[] {
  const roots = new Set<string>();
  if (process.env.WORKSPACES_ROOT) roots.add(process.env.WORKSPACES_ROOT);
  roots.add(path.dirname(projectPath));
  roots.add(path.dirname(path.dirname(projectPath)));
  return Array.from(roots).filter(Boolean);
}

/** Analisa semua proyek tetangga (cached per kombinasi root, 60 detik). */
async function collectSiblings(projectPath: string): Promise<Map<string, ProjectAnalysis>> {
  const roots = siblingRoots(projectPath);
  const cacheKey = roots.slice().sort().join('|');
  const now = Date.now();
  const cached = siblingCache.get(cacheKey);
  if (cached && now - cached.at < SIBLING_CACHE_TTL_MS) return cached.value;

  const map = new Map<string, ProjectAnalysis>();
  const self = path.resolve(projectPath);
  for (const root of roots) {
    let entries: fs.Dirent[] = [];
    try {
      entries = await fs.promises.readdir(root, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const dir = path.resolve(path.join(root, entry.name));
      if (dir === self || map.has(dir)) continue;
      try {
        const analysis = await analyzeProject(dir);
        if (analysis.preferredPort) map.set(dir, analysis);
      } catch {
        // abaikan proyek yang gagal dibaca
      }
    }
  }

  siblingCache.set(cacheKey, { at: now, value: map });
  return map;
}

/**
 * Peta port yang sedang listen dan dimiliki proses dengan cwd di dalam suatu
 * proyek (via `ss` + /proc/<pid>/cwd). Ini yang membuat server hasil start
 * manual dari terminal tetap terdeteksi sebagai preview proyek tersebut.
 */
async function scanActivePortsByProject(): Promise<Map<string, number[]>> {
  const now = Date.now();
  if (activePortCache && now - activePortCache.at < ACTIVE_SCAN_TTL_MS) {
    return activePortCache.value;
  }

  const result = new Map<string, number[]>();
  if (process.platform === 'linux') {
    try {
      const { stdout } = await execFileAsync('ss', ['-ltn', '-p'], { timeout: 2500, maxBuffer: 1024 * 1024 });
      const pidPorts = new Map<number, Set<number>>();

      for (const line of stdout.split('\n')) {
        if (!/^\s*LISTEN\b/.test(line)) continue;
        const portMatch = line.match(/:(\d+)\s+\S+\s+users:\(/);
        if (!portMatch) continue;
        const pidMatch = line.match(/pid=(\d+)/);
        if (!pidMatch) continue;
        const pid = Number.parseInt(pidMatch[1], 10);
        const port = Number.parseInt(portMatch[1], 10);
        if (!pid || !port) continue;
        if (!pidPorts.has(pid)) pidPorts.set(pid, new Set());
        pidPorts.get(pid)!.add(port);
      }

      for (const [pid, ports] of pidPorts) {
        try {
          const cwd = await fs.promises.readlink(`/proc/${pid}/cwd`);
          const key = path.resolve(cwd);
          const merged = new Set(result.get(key) || []);
          for (const p of ports) merged.add(p);
          result.set(key, Array.from(merged));
        } catch {
          // proses sudah mati / tidak berhak membaca
        }
      }
    } catch {
      // `ss` tidak tersedia: lanjut tanpa deteksi proses (fallback ke config)
    }
  }

  activePortCache = { at: now, value: result };
  return result;
}

/**
 * Alokasi port privat dihitung joint untuk SEMUA proyek yang diketahui
 * (bukan per-proyek sendiri-sendiri), supaya dua proyek yang sama-sama
 * memilih port bawaan yang sama tidak pernah jatuh ke port yang sama.
 *
 * Aturan: urutkan proyek berdasarkan path (deterministik), klaim port bawaan
 * pertama yang belum dipakai; yang kalah digeser ke port bebas terdekat.
 * Port yang sedang dipakai proses proyek lain ikut dianggap terklaim.
 */
async function assignPrivatePort(
  analysis: ProjectAnalysis
): Promise<{ port: number | null; source: PreviewContext['portSource'] }> {
  if (!analysis.preferredPort) return { port: null, source: 'fallback' };

  const self = analysis.path;
  const siblings = await collectSiblings(self);
  const active = await scanActivePortsByProject();

  const entries: Array<[string, ProjectAnalysis]> = [];
  for (const [dir, sib] of siblings) entries.push([dir, sib]);
  entries.push([self, analysis]);
  entries.sort(([a], [b]) => a.localeCompare(b));

  const taken = new Set<number>();
  for (const [dir, ports] of active) {
    if (dir === self) continue;
    for (const p of ports) taken.add(p);
  }

  let bumped = false;
  for (const [dir, candidate0] of entries) {
    let candidate = candidate0.preferredPort;
    if (!candidate) continue;
    let placed = false;
    for (let i = 0; i < MAX_PORT_PROBE; i++) {
      if (candidate > 65000) candidate = 8000;
      if (!taken.has(candidate)) {
        taken.add(candidate);
        if (dir === self) {
          return {
            port: candidate,
            source: i === 0 && !bumped ? 'project-config' : 'fallback',
          };
        }
        placed = true;
        break;
      }
      candidate++;
      if (dir === self) bumped = true;
    }
    if (!placed && dir === self) return { port: null, source: 'fallback' };
  }

  return { port: null, source: 'fallback' };
}

/**
 * Probe HTTP singkat: benar hanya jika port menjawab protokol HTTP.
 * Berguna menyaring port non-web milik proses yang sama (adb, dsb) agar
 * preview mengarah ke server web yang benar.
 */
function probeHttp(port: number, timeoutMs = 800): Promise<boolean> {
  return new Promise((resolve) => {
    const req = http.get({ host: '127.0.0.1', port, path: '/', timeout: timeoutMs }, (res) => {
      res.resume();
      resolve(true);
    });
    req.on('timeout', () => {
      req.destroy();
      resolve(false);
    });
    req.on('error', () => resolve(false));
  });
}

export async function getPreviewContext(
  projectPath: string,
  opts: { fresh?: boolean } = {}
): Promise<PreviewContext> {
  const key = path.resolve(projectPath);

  if (opts.fresh) {
    // Paksa baca ulang package.json/status port terbaru untuk request eksplisit
    analysisCache.delete(key);
    activePortCache = null;
  }

  const analysis = await analyzeProject(key);
  const running = processManager.getDevServerStatus(key) || processManager.getDevServerStatus(projectPath);
  const active = await scanActivePortsByProject();

  // 1. Dev server yang dijalankan ArtaStudio
  // 2. Proses nyata dengan cwd di dalam proyek ini (start manual dari terminal)
  // 3. Port config proyek yang sudah listen
  let port: number | null = null;
  let url: string | null = null;
  let status: PreviewStatus = 'idle';
  let portSource: PreviewContext['portSource'] = 'fallback';

  const projectActivePorts = active.get(key) || [];
  const managedPort =
    running?.status === 'running' || running?.status === 'starting' ? running.port : undefined;

  // Kandidat port milik proyek ini, diurutkan: milik ArtaStudio -> port bawaan
  // config -> port lain yang listen dengan cwd proyek ini.
  const candidates = [
    ...(managedPort ? [managedPort] : []),
    ...(analysis.preferredPort && projectActivePorts.includes(analysis.preferredPort)
      ? [analysis.preferredPort]
      : []),
    ...projectActivePorts.filter((p) => p !== managedPort && p !== analysis.preferredPort),
  ];

  // Port dev server harus benar-benar menjawab HTTP (menyaring port non-web
  // milik proses sama, misal adb) kecuali memang dikelola ArtaStudio.
  let listeningPort: number | undefined = managedPort;
  if (!listeningPort) {
    for (const candidate of candidates) {
      if (await probeHttp(candidate)) {
        listeningPort = candidate;
        break;
      }
    }
  }

  if (running && (running.status === 'running' || running.status === 'starting')) {
    status = running.status === 'running' ? 'running' : 'starting';
  }

  if (listeningPort) {
    const alive = status === 'running' || status === 'starting' ? true : await isPortActive(listeningPort);
    if (alive) {
      port = listeningPort;
      url = `http://localhost:${listeningPort}`;
      status = 'running';
      portSource = 'running-process';
    }
  }

  if (port === null) {
    const claimed = await assignPrivatePort(analysis);
    port = claimed.port;
    portSource = claimed.source;
    url = port ? `http://localhost:${port}` : null;
    status = 'idle';
    if (port && (await isPortActive(port))) status = 'running';
  }

  const ctx: PreviewContext = {
    projectName: path.basename(key),
    projectPath: key,
    framework: analysis.framework,
    port,
    url,
    status,
    startCommand: analysis.startCommand,
    portCommand: port
      ? buildCommands(analysis.scripts, analysis.framework, port).portCommand
      : analysis.portCommand,
    portSource,
  };

  return ctx;
}

/**
 * Blok konteks ringkas yang disisipkan ke prompt AI supaya model langsung tahu
 * lokasi proyek, port privat, dan URL preview tanpa perlu bertanya.
 */
export async function buildAiContextPrefix(
  projectPath: string,
  previewUrl?: string
): Promise<string> {
  try {
    const ctx = await getPreviewContext(projectPath);
    const target = previewUrl || ctx.url || 'port proyek';
    const portNote = ctx.port ? ` (port privat proyek ini: ${ctx.port})` : '';
    return (
      `[Konteks ArtaStudio] Kamu berada di proyek "${ctx.projectName}" ` +
      `(framework ${ctx.framework}) dengan root ${ctx.projectPath}. ` +
      `Preview dev server: ${target}${portNote}. ` +
      `Jalankan/menyalakan server hanya di port tersebut dan jangan tanya lagi lokasi proyek, port, atau apa itu ArtaStudio.`
    );
  } catch {
    return '';
  }
}

export function clearPreviewContextCache(): void {
  analysisCache.clear();
  siblingCache.clear();
  activePortCache = null;
}
