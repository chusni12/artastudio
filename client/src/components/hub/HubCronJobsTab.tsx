import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Clock,
  Play,
  CheckCircle2,
  AlertCircle,
  Calendar,
  Zap,
  Plus,
  Search,
  Power,
  RotateCcw,
  Trash2,
  ExternalLink,
  ShieldCheck,
  Activity,
  Sparkles,
  X,
  Code,
  Copy,
  Check,
  FileCode,
  Server,
  Cloud,
  ChevronDown,
  Info,
  Timer,
  CheckCircle,
  AlertTriangle,
} from 'lucide-react';

export interface CronJobItem {
  id: string;
  name: string;
  description: string;
  cronExpression: string;
  scheduleReadable: string;
  targetHandler: string;
  enabled: boolean;
  lastRun?: {
    timestamp: string;
    status: 'success' | 'failed' | 'running';
    statusCode: number;
    durationMs: number;
    message?: string;
  };
  nextRunSeconds?: number;
  tags?: string[];
}

export interface HubCronJobsTabProps {
  projectPath?: string;
  projectName?: string;
  className?: string;
}

const DEFAULT_CRON_JOBS: CronJobItem[] = [
  {
    id: 'backup-sqlite-r2',
    name: 'Backup Database SQLite ke R2',
    description: 'Snapshot D1 / SQLite database terenkripsi dan simpan ke Cloudflare R2 bucket cold storage',
    cronExpression: '0 0 * * *',
    scheduleReadable: 'Setiap Hari jam 00:00 UTC',
    targetHandler: 'handlers/backup-sqlite-r2.ts:runBackup',
    enabled: true,
    lastRun: {
      timestamp: '18 menit yang lalu',
      status: 'success',
      statusCode: 200,
      durationMs: 340,
      message: 'Snapshot r2://artaloka-backups/d1-2026-03-30.sqlite.gz created (4.2 MB)',
    },
    nextRunSeconds: 3840,
    tags: ['Database', 'R2 Storage', 'Critical'],
  },
  {
    id: 'sync-cache-midtrans',
    name: 'Sinkronisasi Cache Midtrans',
    description: 'Verifikasi status transaksi pending Midtrans Snap API dan reconcile webhook callbacks',
    cronExpression: '*/10 * * * *',
    scheduleReadable: 'Setiap 10 Menit',
    targetHandler: 'handlers/midtrans-sync.ts:reconcilePendingPayments',
    enabled: true,
    lastRun: {
      timestamp: '3 menit yang lalu',
      status: 'success',
      statusCode: 200,
      durationMs: 185,
      message: 'Settlement confirmed for 3 orders, 0 expired',
    },
    nextRunSeconds: 420,
    tags: ['Payment', 'Midtrans', 'Sync'],
  },
  {
    id: 'ai-daily-summarizer',
    name: 'AI Daily Analytics Summarizer',
    description: 'Agregasi metrik pengunjung, konversi galeri lukisan, dan rekap AI artist prompt insights',
    cronExpression: '0 6 * * *',
    scheduleReadable: 'Setiap Hari jam 06:00 UTC',
    targetHandler: 'handlers/analytics-summary.ts:generateDailyReport',
    enabled: true,
    lastRun: {
      timestamp: '4 jam yang lalu',
      status: 'success',
      statusCode: 200,
      durationMs: 1420,
      message: 'Daily report digested, sent to Slack #artaloka-ops',
    },
    nextRunSeconds: 18240,
    tags: ['Analytics', 'Workers AI', 'Reporting'],
  },
  {
    id: 'cleanup-temp-uploads',
    name: 'Cleanup Temp Uploads',
    description: 'Purge file temporary staging di R2 uploads bucket yang berumur lebih dari 24 jam',
    cronExpression: '0 2 * * 0',
    scheduleReadable: 'Setiap Minggu jam 02:00 UTC',
    targetHandler: 'handlers/r2-cleanup.ts:purgeTempFiles',
    enabled: false,
    lastRun: {
      timestamp: '5 hari yang lalu',
      status: 'success',
      statusCode: 200,
      durationMs: 520,
      message: 'Purged 142 orphaned upload fragments (1.1 GB freed)',
    },
    nextRunSeconds: 144000,
    tags: ['Storage', 'Maintenance'],
  },
  {
    id: 'edge-health-probe',
    name: 'Edge Healthcheck & Failover Probe',
    description: 'Ping Cloudflare D1, KV replica, dan upstream image CDN edge nodes',
    cronExpression: '*/5 * * * *',
    scheduleReadable: 'Setiap 5 Menit',
    targetHandler: 'handlers/healthcheck.ts:pingEdgeNodes',
    enabled: true,
    lastRun: {
      timestamp: '1 menit yang lalu',
      status: 'success',
      statusCode: 200,
      durationMs: 94,
      message: 'All 8 edge PoPs healthy, latency avg 31ms',
    },
    nextRunSeconds: 240,
    tags: ['Health', 'Network'],
  },
];

interface QuickTemplate {
  name: string;
  badge: string;
  expression: string;
  readable: string;
  description: string;
}

const QUICK_TEMPLATES: QuickTemplate[] = [
  {
    name: 'Setiap 5 Menit',
    badge: 'High Frequency',
    expression: '*/5 * * * *',
    readable: 'Setiap 5 Menit',
    description: 'Cocok untuk health check, polling queue mendesak, atau ping API',
  },
  {
    name: 'Setiap Jam (Hourly)',
    badge: 'Hourly',
    expression: '0 * * * *',
    readable: 'Setiap Jam di menit ke-0',
    description: 'Sangat cocok untuk sinkronisasi cache parsial & aggregate metrik per jam',
  },
  {
    name: 'Setiap Hari (00:00 UTC)',
    badge: 'Daily Midnight',
    expression: '0 0 * * *',
    readable: 'Setiap Hari jam 00:00 UTC',
    description: 'Standar backup database harian, reset kuota, dan arsip log',
  },
  {
    name: 'Setiap Hari (06:00 UTC)',
    badge: 'Daily Morning',
    expression: '0 6 * * *',
    readable: 'Setiap Hari jam 06:00 UTC (13:00 WIB)',
    description: 'Waktu ideal untuk ringkasan pagi, newsletter, dan AI summarizer',
  },
  {
    name: 'Setiap Minggu (Weekly)',
    badge: 'Weekly',
    expression: '0 0 * * 0',
    readable: 'Setiap Hari Minggu jam 00:00 UTC',
    description: 'Pembersihan storage kadaluarsa, rebuild vacuum SQLite D1, audit mingguan',
  },
  {
    name: 'Setiap Bulan (Monthly)',
    badge: 'Monthly',
    expression: '0 0 1 * *',
    readable: 'Tanggal 1 Setiap Bulan jam 00:00 UTC',
    description: 'Laporan invoice bulanan, audit kepatuhan, dan roll log bulanan',
  },
];

// Helper to translate common cron patterns into human readable Indonesian
function parseCronToReadable(expr: string): string {
  const parts = expr.trim().split(/\s+/);
  if (parts.length !== 5) return 'Custom Cron Expression (' + expr + ')';
  const [min, hour, dom, mon, dow] = parts;

  if (min === '*/5' && hour === '*' && dom === '*' && mon === '*' && dow === '*') return 'Setiap 5 Menit';
  if (min === '*/10' && hour === '*' && dom === '*' && mon === '*' && dow === '*') return 'Setiap 10 Menit';
  if (min === '*/15' && hour === '*' && dom === '*' && mon === '*' && dow === '*') return 'Setiap 15 Menit';
  if (min === '*/30' && hour === '*' && dom === '*' && mon === '*' && dow === '*') return 'Setiap 30 Menit';
  if (min === '0' && hour === '*' && dom === '*' && mon === '*' && dow === '*') return 'Setiap Jam di menit ke-0';
  if (min === '0' && hour === '0' && dom === '*' && mon === '*' && dow === '*') return 'Setiap Hari jam 00:00 UTC';
  if (min === '0' && hour !== '*' && dom === '*' && mon === '*' && dow === '*') {
    const h = hour.padStart(2, '0');
    return `Setiap Hari jam ${h}:00 UTC`;
  }
  if (min === '0' && hour === '0' && dom === '*' && mon === '*' && dow === '0') return 'Setiap Minggu jam 00:00 UTC';
  if (min === '0' && hour === '0' && dom === '1' && mon === '*' && dow === '*') return 'Tanggal 1 Setiap Bulan jam 00:00 UTC';

  return `Cron Pattern: ${expr}`;
}

export const HubCronJobsTab: React.FC<HubCronJobsTabProps> = ({
  projectPath,
  projectName = 'artaloka-edge-suite',
  className = '',
}) => {
  const storageKey = `artaloka_cron_jobs_${projectName}`;

  // State
  const [jobs, setJobs] = useState<CronJobItem[]>(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        return JSON.parse(saved);
      }
    } catch (e) {
      console.warn('Failed to parse saved cron jobs', e);
    }
    return DEFAULT_CRON_JOBS;
  });

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [runningJobId, setRunningJobId] = useState<string | null>(null);
  const [feedbackToast, setFeedbackToast] = useState<{ id: string; message: string; type: 'success' | 'info' | 'error' } | null>(null);

  // Countdown timer for next execution
  const [nextExecutionSeconds, setNextExecutionSeconds] = useState<number>(142);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isWranglerModalOpen, setIsWranglerModalOpen] = useState(false);
  const [copiedWrangler, setCopiedWrangler] = useState(false);

  // Form State for Adding Job
  const [formName, setFormName] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formExpression, setFormExpression] = useState('0 0 * * *');
  const [formHandler, setFormHandler] = useState('handlers/scheduled-task.ts:handleCron');
  const [formEnabled, setFormEnabled] = useState(true);
  const [formTags, setFormTags] = useState('Maintenance, Workers');
  const [customCronParts, setCustomCronParts] = useState({
    minute: '0',
    hour: '0',
    dayOfMonth: '*',
    month: '*',
    dayOfWeek: '*',
  });

  // Save to local storage
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(jobs));
    } catch (e) {
      console.error('Failed to save cron jobs to localStorage', e);
    }
  }, [jobs, storageKey]);

  // Live countdown timer ticker
  useEffect(() => {
    const timer = setInterval(() => {
      setNextExecutionSeconds((prev) => {
        if (prev <= 1) {
          return 300; // Reset countdown to 5 minutes
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Format seconds to HH:MM:SS
  const formatCountdown = (seconds: number) => {
    const hrs = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    return `${hrs.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  // Header Calculations
  const activeCount = useMemo(() => jobs.filter((j) => j.enabled).length, [jobs]);
  const totalCount = jobs.length;
  const totalExecutionsThisMonth = '14,820';
  const successRate = '99.98%';

  // Next running job name calculation
  const nextJobName = useMemo(() => {
    const activeJobs = jobs.filter((j) => j.enabled);
    if (activeJobs.length === 0) return 'Tidak ada job aktif';
    return activeJobs[0].name;
  }, [jobs]);

  // Filtered jobs list
  const filteredJobs = useMemo(() => {
    return jobs.filter((job) => {
      const matchSearch =
        job.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        job.targetHandler.toLowerCase().includes(searchQuery.toLowerCase()) ||
        job.cronExpression.toLowerCase().includes(searchQuery.toLowerCase()) ||
        job.description.toLowerCase().includes(searchQuery.toLowerCase());

      const matchStatus =
        statusFilter === 'all' ? true : statusFilter === 'active' ? job.enabled : !job.enabled;

      return matchSearch && matchStatus;
    });
  }, [jobs, searchQuery, statusFilter]);

  // Handle Switch Toggle
  const handleToggleJob = (id: string) => {
    setJobs((prev) =>
      prev.map((j) => {
        if (j.id === id) {
          const newStatus = !j.enabled;
          showToast(
            `Job "${j.name}" ${newStatus ? 'diaktifkan' : 'dinonaktifkan'}`,
            newStatus ? 'success' : 'info'
          );
          return { ...j, enabled: newStatus };
        }
        return j;
      })
    );
  };

  // Handle Manual Trigger
  const handleTriggerNow = (job: CronJobItem) => {
    if (runningJobId) return;

    setRunningJobId(job.id);
    showToast(`Memulai manual trigger: ${job.name}...`, 'info');

    // Simulate Cloudflare Cron Trigger dispatch
    setTimeout(() => {
      const execTime = Math.floor(Math.random() * 250) + 120; // 120ms - 370ms
      const isSuccess = true;

      setJobs((prev) =>
        prev.map((j) => {
          if (j.id === job.id) {
            return {
              ...j,
              lastRun: {
                timestamp: 'Baru saja',
                status: isSuccess ? 'success' : 'failed',
                statusCode: 200,
                durationMs: execTime,
                message: `Manual trigger executed successfully via ArtaStudio Edge dispatcher (${execTime}ms)`,
              },
            };
          }
          return j;
        })
      );

      setRunningJobId(null);
      showToast(
        `Sukses! Job "${job.name}" selesai dijalankan dalam ${execTime}ms (HTTP 200 OK)`,
        'success'
      );
    }, 1200);
  };

  // Handle Delete
  const handleDeleteJob = (id: string, name: string) => {
    if (window.confirm(`Hapus cron job "${name}"? Tindakan ini tidak dapat dibatalkan.`)) {
      setJobs((prev) => prev.filter((j) => j.id !== id));
      showToast(`Job "${name}" telah dihapus`, 'info');
    }
  };

  const showToast = (message: string, type: 'success' | 'info' | 'error') => {
    const toastId = Math.random().toString();
    setFeedbackToast({ id: toastId, message, type });
    setTimeout(() => {
      setFeedbackToast((current) => (current?.id === toastId ? null : current));
    }, 3800);
  };

  // Cron Expression Form Helpers
  const applyTemplate = (tpl: QuickTemplate) => {
    setFormExpression(tpl.expression);
    const parts = tpl.expression.split(' ');
    if (parts.length === 5) {
      setCustomCronParts({
        minute: parts[0],
        hour: parts[1],
        dayOfMonth: parts[2],
        month: parts[3],
        dayOfWeek: parts[4],
      });
    }
  };

  const handleCustomPartChange = (field: keyof typeof customCronParts, value: string) => {
    const updated = { ...customCronParts, [field]: value };
    setCustomCronParts(updated);
    const expr = `${updated.minute} ${updated.hour} ${updated.dayOfMonth} ${updated.month} ${updated.dayOfWeek}`;
    setFormExpression(expr);
  };

  const handleAddJobSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) {
      showToast('Nama cron job tidak boleh kosong', 'error');
      return;
    }

    const cleanExpr = formExpression.trim();
    if (cleanExpr.split(/\s+/).length !== 5) {
      showToast('Ekspresi cron harus memiliki 5 token (menit jam dom bulan dow)', 'error');
      return;
    }

    const newJob: CronJobItem = {
      id: `cron-${Date.now()}`,
      name: formName.trim(),
      description: formDescription.trim() || 'Custom Cloudflare Edge scheduled task',
      cronExpression: cleanExpr,
      scheduleReadable: parseCronToReadable(cleanExpr),
      targetHandler: formHandler.trim() || 'handlers/worker.ts:scheduled',
      enabled: formEnabled,
      lastRun: undefined,
      nextRunSeconds: 3600,
      tags: formTags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
    };

    setJobs((prev) => [newJob, ...prev]);
    setIsModalOpen(false);
    showToast(`Cron job "${newJob.name}" berhasil ditambahkan!`, 'success');

    // Reset Form
    setFormName('');
    setFormDescription('');
    setFormExpression('0 0 * * *');
    setCustomCronParts({
      minute: '0',
      hour: '0',
      dayOfMonth: '*',
      month: '*',
      dayOfWeek: '*',
    });
    setFormHandler('handlers/scheduled-task.ts:handleCron');
  };

  // Generate Wrangler configuration snippet
  const wranglerSnippet = useMemo(() => {
    const activeCrons = jobs.filter((j) => j.enabled).map((j) => j.cronExpression);
    const jsonConfig = {
      triggers: {
        crons: activeCrons,
      },
    };
    return `// wrangler.jsonc / wrangler.toml snippet
// Cloudflare Worker Cron Triggers definition
{
  "name": "${projectName}",
  "main": "src/index.ts",
  "compatibility_date": "2026-03-30",
  "triggers": {
    "crons": [
${activeCrons.map((c) => `      "${c}"`).join(',\n')}
    ]
  }
}

/* Handler implementation inside src/index.ts:
export default {
  async scheduled(event: ScheduledEvent, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(handleScheduledEvent(event, env));
  }
};
*/`;
  }, [jobs, projectName]);

  const copyWranglerToClipboard = () => {
    navigator.clipboard.writeText(wranglerSnippet);
    setCopiedWrangler(true);
    setTimeout(() => setCopiedWrangler(false), 2000);
  };

  return (
    <div className={`space-y-6 text-slate-100 ${className}`}>
      {/* Toast Feedback */}
      {feedbackToast && (
        <div
          className={`fixed bottom-6 right-6 z-50 flex items-center gap-3 px-4 py-3 rounded-xl shadow-2xl backdrop-blur-md border text-sm font-medium transition-all transform animate-in fade-in slide-in-from-bottom-3 ${
            feedbackToast.type === 'success'
              ? 'bg-emerald-950/90 text-emerald-200 border-emerald-500/40 shadow-emerald-950/50'
              : feedbackToast.type === 'error'
              ? 'bg-rose-950/90 text-rose-200 border-rose-500/40 shadow-rose-950/50'
              : 'bg-indigo-950/90 text-indigo-200 border-indigo-500/40 shadow-indigo-950/50'
          }`}
        >
          {feedbackToast.type === 'success' && <CheckCircle className="w-5 h-5 text-emerald-400 shrink-0" />}
          {feedbackToast.type === 'error' && <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0" />}
          {feedbackToast.type === 'info' && <Info className="w-5 h-5 text-indigo-400 shrink-0" />}
          <span>{feedbackToast.message}</span>
        </div>
      )}

      {/* Title & Actions Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800/80 pb-5">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-gradient-to-br from-amber-500/20 to-orange-500/10 border border-amber-500/30 rounded-xl text-amber-400 shadow-inner">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl font-bold tracking-tight text-white flex items-center gap-2">
                Cloudflare Cron Triggers & Scheduled Tasks
                <span className="text-xs px-2.5 py-0.5 rounded-full font-mono bg-amber-500/10 text-amber-300 border border-amber-500/20">
                  Workers v4
                </span>
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Otomatisasi background jobs terdistribusi pada edge global Cloudflare tanpa server backend konvensional.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={() => setIsWranglerModalOpen(true)}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-slate-800/80 hover:bg-slate-700/80 text-slate-300 border border-slate-700/60 transition-colors shadow-sm"
            title="Lihat konfigurasi wrangler.jsonc"
          >
            <FileCode className="w-4 h-4 text-cyan-400" />
            <span>Wrangler Config</span>
          </button>

          <button
            onClick={() => setIsModalOpen(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 shadow-lg shadow-amber-500/20 transition-all transform active:scale-95"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Cron Job</span>
          </button>
        </div>
      </div>

      {/* 1. Header Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Active Triggers */}
        <div className="bg-slate-800/40 backdrop-blur-sm border border-slate-700/60 rounded-xl p-4 shadow-sm relative overflow-hidden group hover:border-slate-600/80 transition-all">
          <div className="absolute top-0 right-0 w-24 h-24 bg-amber-500/5 rounded-full blur-2xl group-hover:bg-amber-500/10 transition-all pointer-events-none" />
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-medium text-slate-300 uppercase tracking-wider">Active Cron Triggers</span>
            <div className="p-1.5 bg-amber-500/10 text-amber-400 rounded-lg border border-amber-500/20">
              <Zap className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-black text-white font-mono">{activeCount}</span>
            <span className="text-xs text-slate-400 font-medium">/ {totalCount} terdaftar</span>
          </div>
          <div className="mt-2 flex items-center gap-1.5 text-xs text-emerald-400">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
            <span>{activeCount} berjalan di Cloudflare Edge</span>
          </div>
        </div>

        {/* Next Scheduled Execution Timer */}
        <div className="bg-slate-800/40 backdrop-blur-sm border border-slate-700/60 rounded-xl p-4 shadow-sm relative overflow-hidden group hover:border-slate-600/80 transition-all">
          <div className="absolute top-0 right-0 w-24 h-24 bg-cyan-500/5 rounded-full blur-2xl group-hover:bg-cyan-500/10 transition-all pointer-events-none" />
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-medium text-slate-300 uppercase tracking-wider">Next Execution</span>
            <div className="p-1.5 bg-cyan-500/10 text-cyan-400 rounded-lg border border-cyan-500/20">
              <Timer className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-black text-cyan-300 font-mono tracking-tight">
              {formatCountdown(nextExecutionSeconds)}
            </span>
            <span className="text-xs text-slate-400 font-mono">UTC</span>
          </div>
          <div className="mt-2 text-xs text-slate-400 truncate flex items-center gap-1" title={nextJobName}>
            <span className="text-slate-500">Target:</span>
            <span className="text-cyan-400 font-medium truncate">{nextJobName}</span>
          </div>
        </div>

        {/* Total Executions This Month */}
        <div className="bg-slate-800/40 backdrop-blur-sm border border-slate-700/60 rounded-xl p-4 shadow-sm relative overflow-hidden group hover:border-slate-600/80 transition-all">
          <div className="absolute top-0 right-0 w-24 h-24 bg-indigo-500/5 rounded-full blur-2xl group-hover:bg-indigo-500/10 transition-all pointer-events-none" />
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-medium text-slate-300 uppercase tracking-wider">Total Runs (Month)</span>
            <div className="p-1.5 bg-indigo-500/10 text-indigo-400 rounded-lg border border-indigo-500/20">
              <Activity className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-black text-white font-mono">{totalExecutionsThisMonth}</span>
            <span className="text-xs text-emerald-400 font-medium bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/20">
              +14.2%
            </span>
          </div>
          <div className="mt-2 text-xs text-slate-400">
            0 worker invokation failures tercatat
          </div>
        </div>

        {/* Success Rate */}
        <div className="bg-slate-800/40 backdrop-blur-sm border border-slate-700/60 rounded-xl p-4 shadow-sm relative overflow-hidden group hover:border-slate-600/80 transition-all">
          <div className="absolute top-0 right-0 w-24 h-24 bg-emerald-500/5 rounded-full blur-2xl group-hover:bg-emerald-500/10 transition-all pointer-events-none" />
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-medium text-slate-300 uppercase tracking-wider">Success Rate</span>
            <div className="p-1.5 bg-emerald-500/10 text-emerald-400 rounded-lg border border-emerald-500/20">
              <ShieldCheck className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-black text-emerald-400 font-mono">{successRate}</span>
            <span className="text-xs text-slate-400">SLA Met</span>
          </div>
          <div className="mt-2 flex items-center gap-1.5 text-xs text-emerald-300">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
            <span>High Reliability Edge Worker</span>
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-slate-900/40 p-3 rounded-xl border border-slate-800">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Cari job, handler, atau cron..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-slate-800/70 border border-slate-700/70 rounded-lg pl-9 pr-3 py-1.5 text-xs text-slate-200 placeholder-slate-400 focus:outline-none focus:border-amber-500/60 focus:ring-1 focus:ring-amber-500/30 transition-all"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 self-end sm:self-center w-full sm:w-auto">
          <button
            onClick={() => setStatusFilter('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              statusFilter === 'all'
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30 font-semibold'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
            }`}
          >
            Semua ({jobs.length})
          </button>
          <button
            onClick={() => setStatusFilter('active')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              statusFilter === 'active'
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-semibold'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
            }`}
          >
            Aktif ({jobs.filter((j) => j.enabled).length})
          </button>
          <button
            onClick={() => setStatusFilter('inactive')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              statusFilter === 'inactive'
                ? 'bg-slate-700/50 text-slate-200 border border-slate-600/50 font-semibold'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
            }`}
          >
            Non-aktif ({jobs.filter((j) => !j.enabled).length})
          </button>
        </div>
      </div>

      {/* 2. Scheduled Jobs Table/List */}
      <div className="bg-slate-900/50 border border-slate-800/80 rounded-xl overflow-hidden shadow-lg backdrop-blur-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-800 bg-slate-800/40 text-slate-400 font-semibold uppercase tracking-wider text-[11px]">
                <th className="py-3 px-4 w-12 text-center">Status</th>
                <th className="py-3 px-4">Nama Job & Deskripsi</th>
                <th className="py-3 px-4">Jadwal & Cron Format</th>
                <th className="py-3 px-4">Target Handler</th>
                <th className="py-3 px-4">Last Run Status</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {filteredJobs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400">
                    <Clock className="w-8 h-8 text-slate-600 mx-auto mb-2" />
                    <p className="font-medium text-slate-300">Tidak ada cron job ditemukan</p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {searchQuery
                        ? 'Coba kata kunci pencarian yang berbeda.'
                        : 'Klik "+ Tambah Cron Job" untuk membuat pemicu terjadwal baru.'}
                    </p>
                  </td>
                </tr>
              ) : (
                filteredJobs.map((job) => {
                  const isRunning = runningJobId === job.id;

                  return (
                    <tr
                      key={job.id}
                      className={`hover:bg-slate-800/30 transition-colors ${
                        !job.enabled ? 'opacity-65 bg-slate-950/20' : ''
                      }`}
                    >
                      {/* Enable / Disable Switch Toggle */}
                      <td className="py-4 px-4 text-center align-middle">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={job.enabled}
                          onClick={() => handleToggleJob(job.id)}
                          className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-amber-500/50 ${
                            job.enabled ? 'bg-emerald-500' : 'bg-slate-700'
                          }`}
                          title={job.enabled ? 'Nonaktifkan Job' : 'Aktifkan Job'}
                        >
                          <span
                            className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                              job.enabled ? 'translate-x-4' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </td>

                      {/* Job Name & Description */}
                      <td className="py-4 px-4 align-middle">
                        <div className="flex flex-col gap-1 max-w-sm">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-slate-100 text-sm">{job.name}</span>
                            {job.enabled ? (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                                Active
                              </span>
                            ) : (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-slate-800 text-slate-400 border border-slate-700">
                                Disabled
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-400 line-clamp-2 leading-relaxed">
                            {job.description}
                          </p>
                          {job.tags && job.tags.length > 0 && (
                            <div className="flex flex-wrap gap-1 mt-0.5">
                              {job.tags.map((tag) => (
                                <span
                                  key={tag}
                                  className="text-[10px] px-1.5 py-0.2 rounded bg-slate-800/80 text-slate-400 border border-slate-700/50"
                                >
                                  #{tag}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </td>

                      {/* Schedule Expression: readable + cron */}
                      <td className="py-4 px-4 align-middle">
                        <div className="space-y-1">
                          <div className="flex items-center gap-1.5 text-slate-200 font-medium">
                            <Calendar className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                            <span>{job.scheduleReadable}</span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <code className="text-[11px] font-mono bg-slate-950/80 px-2 py-0.5 rounded text-amber-300 border border-slate-700/60 shadow-inner">
                              {job.cronExpression}
                            </code>
                          </div>
                        </div>
                      </td>

                      {/* Target Handler / Worker function */}
                      <td className="py-4 px-4 align-middle">
                        <div className="flex items-center gap-1.5">
                          <Server className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                          <code className="font-mono text-xs text-cyan-300 bg-cyan-950/30 px-2 py-0.5 rounded border border-cyan-800/40">
                            {job.targetHandler}
                          </code>
                        </div>
                      </td>

                      {/* Last Run Status */}
                      <td className="py-4 px-4 align-middle">
                        {isRunning ? (
                          <div className="flex items-center gap-2 text-amber-400 bg-amber-950/30 px-2.5 py-1 rounded-lg border border-amber-500/30 animate-pulse">
                            <RotateCcw className="w-3.5 h-3.5 animate-spin" />
                            <span className="font-medium text-xs">Sedang Berjalan...</span>
                          </div>
                        ) : job.lastRun ? (
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              {job.lastRun.statusCode === 200 ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-500/10 text-emerald-300 border border-emerald-500/30">
                                  <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                                  Success {job.lastRun.statusCode}
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-rose-500/10 text-rose-300 border border-rose-500/30">
                                  <AlertCircle className="w-3 h-3 text-rose-400" />
                                  Error {job.lastRun.statusCode}
                                </span>
                              )}
                              <span className="text-[11px] font-mono text-slate-400">
                                {job.lastRun.durationMs}ms
                              </span>
                            </div>
                            <div className="text-[10px] text-slate-400 flex items-center gap-1">
                              <span>Waktu:</span>
                              <span className="text-slate-300">{job.lastRun.timestamp}</span>
                            </div>
                          </div>
                        ) : (
                          <span className="text-slate-500 text-xs italic">Belum pernah dijalankan</span>
                        )}
                      </td>

                      {/* Actions: Trigger Now & Delete */}
                      <td className="py-4 px-4 align-middle text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => handleTriggerNow(job)}
                            disabled={isRunning}
                            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all shadow-sm ${
                              isRunning
                                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 cursor-wait'
                                : 'bg-slate-800 hover:bg-amber-500 hover:text-slate-950 text-amber-400 border border-amber-500/30 hover:border-amber-400 active:scale-95'
                            }`}
                            title="Trigger Now (Manual Run)"
                          >
                            <Play className={`w-3.5 h-3.5 ${isRunning ? 'animate-spin' : 'fill-current'}`} />
                            <span>{isRunning ? 'Running...' : 'Trigger Now'}</span>
                          </button>

                          <button
                            onClick={() => handleDeleteJob(job.id, job.name)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors border border-transparent hover:border-rose-500/20"
                            title="Hapus Job"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Cloudflare Edge Worker Architecture Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-slate-800/80 to-slate-900 border border-slate-700/60 rounded-xl p-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-amber-500/10 rounded-xl border border-amber-500/20 text-amber-400">
            <Cloud className="w-5 h-5" />
          </div>
          <div>
            <h4 className="text-sm font-semibold text-white flex items-center gap-2">
              Cloudflare Edge Triggers Execution Protocol
              <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                Active
              </span>
            </h4>
            <p className="text-xs text-slate-400 mt-0.5">
              Semua pemicu di atas dikonfigurasikan di layer edge V8 isolate Cloudflare. Scheduled handler menerima objek{' '}
              <code className="text-amber-300 font-mono text-[11px]">ScheduledEvent</code> tanpa overhead cold-start.
            </p>
          </div>
        </div>
        <button
          onClick={() => setIsWranglerModalOpen(true)}
          className="text-xs text-amber-400 hover:text-amber-300 font-medium flex items-center gap-1.5 shrink-0 bg-amber-500/10 hover:bg-amber-500/20 px-3 py-1.5 rounded-lg border border-amber-500/30 transition-colors"
        >
          <span>Inspeksi wrangler.jsonc</span>
          <ChevronDown className="w-3.5 h-3.5 -rotate-90" />
        </button>
      </div>

      {/* 3. "+ Tambah Cron Job" Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-slate-900 border border-slate-700/80 rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl p-6 text-slate-100 space-y-5">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-800 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-amber-500/10 text-amber-400 rounded-xl border border-amber-500/20">
                  <Plus className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-white">Tambah Cloudflare Cron Trigger</h3>
                  <p className="text-xs text-slate-400">
                    Definisikan jadwal cron expression dan kaitkan ke handler worker edge
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Quick Templates Picker */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                Quick Templates (Pilih Template Jadwal Cepat)
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {QUICK_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.expression}
                    type="button"
                    onClick={() => applyTemplate(tpl)}
                    className={`p-2.5 text-left rounded-xl border text-xs transition-all ${
                      formExpression === tpl.expression
                        ? 'bg-amber-500/15 border-amber-500/50 text-amber-200 ring-1 ring-amber-500/30'
                        : 'bg-slate-800/60 border-slate-700/60 hover:bg-slate-800 hover:border-slate-600 text-slate-300'
                    }`}
                  >
                    <div className="font-semibold text-white flex items-center justify-between">
                      <span>{tpl.name}</span>
                    </div>
                    <code className="text-[10px] font-mono text-amber-400 mt-1 block">
                      {tpl.expression}
                    </code>
                    <p className="text-[10px] text-slate-400 mt-1 line-clamp-1">
                      {tpl.description}
                    </p>
                  </button>
                ))}
              </div>
            </div>

            {/* Form Fields */}
            <form onSubmit={handleAddJobSubmit} className="space-y-4 pt-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Job Name */}
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-300">
                    Nama Job <span className="text-rose-400">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Contoh: Sync Midtrans Orders"
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    className="w-full bg-slate-800/80 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-500 focus:ring-1 focus:ring-amber-500/30"
                  />
                </div>

                {/* Target Handler */}
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-300">
                    Target Handler / Worker Function <span className="text-rose-400">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="handlers/sync.ts:reconcile"
                    value={formHandler}
                    onChange={(e) => setFormHandler(e.target.value)}
                    className="w-full bg-slate-800/80 border border-slate-700 rounded-lg px-3 py-2 text-xs font-mono text-cyan-300 placeholder-slate-500 focus:outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500/30"
                  />
                </div>
              </div>

              {/* Description */}
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300">Deskripsi Tugas</label>
                <input
                  type="text"
                  placeholder="Keterangan singkat apa yang dijalankan oleh job ini..."
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  className="w-full bg-slate-800/80 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-500 focus:ring-1 focus:ring-amber-500/30"
                />
              </div>

              {/* Cron Expression Builder */}
              <div className="p-4 bg-slate-950/60 rounded-xl border border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" />
                    Cron Expression Builder
                  </label>
                  <span className="text-[11px] font-mono text-slate-400">
                    Format: Minute Hour Dom Month Dow
                  </span>
                </div>

                <div className="grid grid-cols-5 gap-2 text-center">
                  <div>
                    <label className="text-[10px] text-slate-400 block mb-1">Minute (0-59)</label>
                    <input
                      type="text"
                      value={customCronParts.minute}
                      onChange={(e) => handleCustomPartChange('minute', e.target.value)}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg p-1.5 text-center font-mono text-xs text-amber-300 focus:border-amber-500"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-400 block mb-1">Hour (0-23)</label>
                    <input
                      type="text"
                      value={customCronParts.hour}
                      onChange={(e) => handleCustomPartChange('hour', e.target.value)}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg p-1.5 text-center font-mono text-xs text-amber-300 focus:border-amber-500"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-400 block mb-1">Day of Month</label>
                    <input
                      type="text"
                      value={customCronParts.dayOfMonth}
                      onChange={(e) => handleCustomPartChange('dayOfMonth', e.target.value)}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg p-1.5 text-center font-mono text-xs text-amber-300 focus:border-amber-500"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-400 block mb-1">Month (1-12)</label>
                    <input
                      type="text"
                      value={customCronParts.month}
                      onChange={(e) => handleCustomPartChange('month', e.target.value)}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg p-1.5 text-center font-mono text-xs text-amber-300 focus:border-amber-500"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-400 block mb-1">Day of Week (0-6)</label>
                    <input
                      type="text"
                      value={customCronParts.dayOfWeek}
                      onChange={(e) => handleCustomPartChange('dayOfWeek', e.target.value)}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg p-1.5 text-center font-mono text-xs text-amber-300 focus:border-amber-500"
                    />
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-slate-800/80">
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-400">Ekspresi Akhir:</span>
                    <code className="text-xs font-mono font-bold text-amber-300 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20">
                      {formExpression}
                    </code>
                  </div>
                  <div className="text-xs text-emerald-400 flex items-center gap-1 font-medium">
                    <Check className="w-3.5 h-3.5" />
                    <span>{parseCronToReadable(formExpression)}</span>
                  </div>
                </div>
              </div>

              {/* Tags and Active Switch */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-300">
                    Tags (pisahkan koma)
                  </label>
                  <input
                    type="text"
                    placeholder="Sync, Payment, Maintenance"
                    value={formTags}
                    onChange={(e) => setFormTags(e.target.value)}
                    className="w-full bg-slate-800/80 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div className="flex items-center gap-3 sm:pt-5">
                  <label className="text-xs font-medium text-slate-300 cursor-pointer flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={formEnabled}
                      onChange={(e) => setFormEnabled(e.target.checked)}
                      className="rounded bg-slate-800 border-slate-700 text-amber-500 focus:ring-amber-500 h-4 w-4"
                    />
                    <span>Aktifkan langsung saat disimpan</span>
                  </label>
                </div>
              </div>

              {/* Modal Action Buttons */}
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-lg text-xs font-medium text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg text-xs font-semibold bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 shadow-lg shadow-amber-500/20 transition-all transform active:scale-95"
                >
                  Simpan Cron Trigger
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Wrangler Configuration Modal */}
      {isWranglerModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-slate-900 border border-slate-700/80 rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl p-6 text-slate-100 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-cyan-500/10 text-cyan-400 rounded-xl border border-cyan-500/20">
                  <Code className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">wrangler.jsonc / wrangler.toml Configuration</h3>
                  <p className="text-xs text-slate-400">
                    Konfigurasi Cloudflare Cron Triggers yang disinkronkan dengan daftar job aktif
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsWranglerModalOpen(false)}
                className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="relative">
              <pre className="p-4 bg-slate-950 rounded-xl border border-slate-800 font-mono text-xs text-cyan-200 overflow-x-auto leading-relaxed">
                {wranglerSnippet}
              </pre>
              <button
                onClick={copyWranglerToClipboard}
                className="absolute top-3 right-3 flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-300 border border-slate-700 transition-colors shadow-md"
              >
                {copiedWrangler ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    <span className="text-emerald-300">Tersalin!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-slate-400" />
                    <span>Salin Config</span>
                  </>
                )}
              </button>
            </div>

            <div className="flex justify-end pt-2">
              <button
                onClick={() => setIsWranglerModalOpen(false)}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-white transition-colors"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default HubCronJobsTab;
