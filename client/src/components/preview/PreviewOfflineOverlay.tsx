import React from 'react';
import { Power, RotateCw, Terminal, MapPin, Server, Zap } from 'lucide-react';
import {
  PreviewContext,
  PreviewServerState,
} from '../../services/previewContextService';

export interface PreviewOfflineOverlayProps {
  state: PreviewServerState;
  context: PreviewContext | null;
  previewUrl: string;
  /** Melempar prompt start-server lengkap ke terminal AI. */
  onStartServer: () => void;
  /** Probe ulang ke URL preview. */
  onRetry: () => void;
  /** Mode ringkas untuk layar sempit (mobile). */
  compact?: boolean;
  className?: string;
}

/**
 * Panel pengganti halaman error bawaan browser ("can't connect") ketika
 * server preview proyek belum menyala. Tombol utamanya melempar prompt
 * otomatis ke terminal AI berisi path proyek, port privat, dan perintah start.
 */
export const PreviewOfflineOverlay: React.FC<PreviewOfflineOverlayProps> = ({
  state,
  context,
  previewUrl,
  onStartServer,
  onRetry,
  compact = false,
  className = '',
}) => {
  if (state !== 'offline') return null;

  const targetUrl = context?.url || previewUrl;
  const command = context?.portCommand || context?.startCommand || 'npm run dev';

  return (
    <div
      className={`absolute inset-0 z-20 flex items-center justify-center p-4 bg-[#070b12]/97 backdrop-blur-sm ${className}`}
      data-testid="preview-offline-overlay"
    >
      <div
        className={`w-full ${
          compact ? 'max-w-sm' : 'max-w-lg'
        } rounded-2xl border border-amber-500/30 bg-[#0c121e] shadow-2xl shadow-black/60 overflow-hidden`}
      >
        {/* Header */}
        <div className="flex items-start gap-3 px-5 pt-5 pb-3">
          <div className="shrink-0 w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center">
            <Power className="w-5 h-5 text-amber-400" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-100 leading-tight">
              Server preview belum menyala
            </h3>
            <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
              Halaman <span className="font-mono text-slate-300">can&apos;t connect</span> di
              belakang panel ini adalah error browser, bukan error kode kamu. Minta AI
              menyalakan server proyek ini.
            </p>
          </div>
        </div>

        {/* Konteks proyek (dinamis dari package.json / config proyek) */}
        <div className="mx-5 mb-4 rounded-xl border border-slate-800 bg-[#070b12] divide-y divide-slate-800/80 overflow-hidden">
          <div className="flex items-center gap-2 px-3 py-2 text-[11px]">
            <MapPin className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            <span className="font-mono text-slate-300 truncate" title={context?.projectPath}>
              {context?.projectPath || 'membaca lokasi proyek...'}
            </span>
          </div>
          <div className="flex items-center gap-2 px-3 py-2 text-[11px]">
            <Server className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            <span className="text-slate-400 shrink-0">Port privat</span>
            <code className="font-mono text-amber-300">{context?.port ?? '-'}</code>
            <span className="text-slate-600">·</span>
            <a
              href={targetUrl}
              target="_blank"
              rel="noreferrer"
              className="font-mono text-indigo-300 hover:text-indigo-200 truncate"
            >
              {targetUrl}
            </a>
          </div>
          <div className="flex items-center gap-2 px-3 py-2 text-[11px]">
            <Terminal className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            <code className="font-mono text-slate-300 truncate">{command}</code>
          </div>
        </div>

        {/* Aksi */}
        <div className="px-5 pb-5 flex flex-col gap-2">
          <button
            type="button"
            onClick={onStartServer}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-[#0c121e] text-xs font-bold shadow-lg shadow-amber-500/20 active:scale-[0.98] transition-all"
            title="Kirim prompt start-server lengkap ke terminal AI"
          >
            <Zap className="w-4 h-4" />
            <span>Nyalakan server di sini</span>
          </button>
          <button
            type="button"
            onClick={onRetry}
            className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-xl border border-slate-700 bg-slate-900/60 hover:border-slate-600 text-slate-300 text-[11px] font-medium active:scale-[0.98] transition-all"
            title="Probe ulang status server preview"
          >
            <RotateCw className="w-3.5 h-3.5" />
            <span>Cek lagi</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default PreviewOfflineOverlay;
