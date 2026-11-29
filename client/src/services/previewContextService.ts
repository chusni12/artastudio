/**
 * Layanan konteks preview di sisi klien (dinamis, tanpa hardcode).
 *
 * - fetchPreviewContext(): membaca port privat, URL, status, dan perintah start
 *   server langsung dari server ArtaStudio (dibaca dari package.json/config proyek).
 * - probePreviewServer(): mengecek apakah URL preview benar-benar merespons,
 *   sehingga panel bisa menampilkan tombol "Nyalakan server di sini" alih-alih
 *   halaman error bawaan browser.
 * - buildStartServerPrompt(): menyusun prompt siap kirim ke terminal AI dengan
 *   konteks lengkap (nama, path, port, URL, perintah).
 */

export type PreviewServerState = 'checking' | 'online' | 'offline';

export interface PreviewContext {
  projectName: string;
  projectPath: string;
  framework: string;
  port: number | null;
  url: string | null;
  status: 'running' | 'starting' | 'idle';
  startCommand: string;
  portCommand: string;
  portSource: 'running-process' | 'project-config' | 'fallback';
}

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-cache, no-store, must-revalidate',
  Pragma: 'no-cache',
};

export async function fetchPreviewContext(projectPath: string): Promise<PreviewContext | null> {
  if (!projectPath) return null;
  try {
    const res = await fetch(
      `/api/process/preview-context?projectPath=${encodeURIComponent(projectPath)}&_t=${Date.now()}`,
      { cache: 'no-store', headers: NO_STORE_HEADERS }
    );
    const data = await res.json();
    if (data?.success && data.context) return data.context as PreviewContext;
    return null;
  } catch {
    return null;
  }
}

/**
 * Probe halus ke URL preview. `mode: 'no-cors'` dipakai karena port preview
 * berbeda dengan port aplikasi (cross-origin); respons tetap dianggap hidup
 * selama koneksi berhasil dibuka. Catatan: mode no-cors mewajibkan
 * `redirect: 'follow'` (default), jadi jangan di-set 'manual'.
 */
export async function probePreviewServer(url: string, timeoutMs = 2500): Promise<boolean> {
  if (!url) return false;
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    await fetch(url, {
      method: 'GET',
      mode: 'no-cors',
      cache: 'no-store',
      signal: controller.signal,
    });
    return true;
  } catch {
    return false;
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * Prompt/perintah start server yang aman dieksekusi baik di shell bash murni
 * maupun di terminal agen AI: menyertakan konteks lengkap (nama, root, port privat,
 * target URL) via echo, berpindah ke root proyek, lalu menjalankan startCommand
 * sesuai config dinamis.
 */
export function buildStartServerPrompt(ctx: PreviewContext): string {
  const target = ctx.url || (ctx.port ? `http://localhost:${ctx.port}` : 'port proyek');
  const run = ctx.portCommand || ctx.startCommand || 'npm run dev';
  const banner = `[ArtaStudio] Menyalakan server: ${ctx.projectName} (${ctx.framework}) | Root: ${ctx.projectPath} | Port: ${ctx.port ?? '-'} | URL: ${target}`;
  return `echo "${banner}" && cd "${ctx.projectPath}" && ${run}`;
}
