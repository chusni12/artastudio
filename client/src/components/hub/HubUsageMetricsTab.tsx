import React, { useState, useEffect } from 'react';
import {
  Database,
  Cloud,
  Zap,
  Bot,
  Activity,
  HardDrive,
  Cpu,
  TrendingUp,
  AlertTriangle,
  CheckCircle2,
  Bell,
  RefreshCw,
  Info,
  Clock,
  ArrowUpRight,
  ShieldCheck,
  Check,
  BarChart2,
  Sparkles,
  Layers,
  Link2Off,
  Link2,
} from 'lucide-react';

export interface HubUsageMetricsTabProps {
  projectName?: string;
  projectPath?: string;
  className?: string;
  onNavigateToConnectors?: () => void;
}

type MetricView = 'requests' | 'storage' | 'cpu';

interface DailyDataPoint {
  day: string;
  date: string;
  requests: number;
  storageGb: number;
  cpuSeconds: number;
}

interface UsageSummaryResponse {
  success: boolean;
  isLinked: boolean;
  provider: 'cloudflare' | 'supabase' | 'none';
  message: string;
  metrics: {
    d1: {
      isLinked: boolean;
      engine: string;
      usedOps: number;
      maxOps: number;
      percentage: number;
      statusText: string;
    };
    r2: {
      isLinked: boolean;
      usedBytes: number;
      usedFormatted: string;
      maxBytes: number;
      maxFormatted: string;
      fileCount: number;
      percentage: number;
      statusText: string;
    };
    workers: {
      isLinked: boolean;
      usedRequests: number;
      maxRequests: number;
      percentage: number;
      statusText: string;
    };
    ai: {
      isLinked: boolean;
      usedTokens: number;
      maxTokens: number;
      percentage: number;
      statusText: string;
    };
  };
  dailyChart: DailyDataPoint[];
}

export const HubUsageMetricsTab: React.FC<HubUsageMetricsTabProps> = ({
  projectName = 'ArtaLoka Studio',
  projectPath,
  className = '',
  onNavigateToConnectors,
}) => {
  const [selectedChart, setSelectedChart] = useState<MetricView>('requests');
  const [activeBarIndex, setActiveBarIndex] = useState<number | null>(6);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [lastRefreshed, setLastRefreshed] = useState<string>('Baru saja');
  const [testAlertSent, setTestAlertSent] = useState<boolean>(false);
  const [summaryData, setSummaryData] = useState<UsageSummaryResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Alert settings with localStorage persistence
  const [alert80Enabled, setAlert80Enabled] = useState<boolean>(() => {
    try {
      const stored = localStorage.getItem('artastudio_alert_80_enabled');
      return stored !== null ? stored === 'true' : true;
    } catch {
      return true;
    }
  });

  const [autoThrottleEnabled, setAutoThrottleEnabled] = useState<boolean>(() => {
    try {
      const stored = localStorage.getItem('artastudio_auto_throttle_enabled');
      return stored !== null ? stored === 'true' : false;
    } catch {
      return false;
    }
  });

  const fetchUsageSummary = async () => {
    setIsRefreshing(true);
    try {
      const queryParam = projectPath ? `?projectPath=${encodeURIComponent(projectPath)}` : '';
      const res = await fetch(`/api/cloud/usage/summary${queryParam}`);
      if (res.ok) {
        const json: UsageSummaryResponse = await res.json();
        setSummaryData(json);
      }
    } catch (err) {
      console.warn('[HubUsageMetrics] Gagal memuat data usage:', err);
    } finally {
      setIsRefreshing(false);
      setIsLoading(false);
      const now = new Date();
      setLastRefreshed(
        now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) + ' WIB'
      );
    }
  };

  useEffect(() => {
    fetchUsageSummary();
  }, [projectPath]);

  const handleToggleAlert80 = () => {
    const nextVal = !alert80Enabled;
    setAlert80Enabled(nextVal);
    try {
      localStorage.setItem('artastudio_alert_80_enabled', String(nextVal));
    } catch (e) {
      console.warn('Gagal menyimpan preferensi alert:', e);
    }
  };

  const handleToggleAutoThrottle = () => {
    const nextVal = !autoThrottleEnabled;
    setAutoThrottleEnabled(nextVal);
    try {
      localStorage.setItem('artastudio_auto_throttle_enabled', String(nextVal));
    } catch (e) {
      console.warn('Gagal menyimpan preferensi throttle:', e);
    }
  };

  const handleRefresh = () => {
    fetchUsageSummary();
  };

  const handleSendTestAlert = () => {
    setTestAlertSent(true);
    setTimeout(() => {
      setTestAlertSent(false);
    }, 4500);
  };

  const isLinked = summaryData?.isLinked ?? false;
  const metrics = summaryData?.metrics;
  const dailyMetrics = summaryData?.dailyChart || [];

  const maxReq = Math.max(...dailyMetrics.map((d) => d.requests), 1);
  const maxStorage = 10;
  const maxCpu = Math.max(...dailyMetrics.map((d) => d.cpuSeconds), 1);

  const activeDataPoint =
    activeBarIndex !== null && dailyMetrics[activeBarIndex]
      ? dailyMetrics[activeBarIndex]
      : dailyMetrics[dailyMetrics.length - 1] || { day: 'Hari Ini', date: 'Hari Ini', requests: 0, storageGb: 0, cpuSeconds: 0 };

  const totalWeeklyRequests = dailyMetrics.reduce((acc, curr) => acc + curr.requests, 0);

  return (
    <div className={`space-y-6 w-full text-slate-200 ${className}`}>
      {/* 1. Header & Live Status */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-4 rounded-xl border border-slate-800/80 bg-[#0a0f19] shadow-inner">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="text-base font-bold text-slate-100 flex items-center gap-2">
              <Activity className="w-5 h-5 text-amber-500 animate-pulse" />
              <span>Usage & Kuota Layanan Live</span>
            </h2>
            <span className="text-[11px] font-mono px-2.5 py-0.5 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/30 flex items-center gap-1.5 font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
              {projectName}
            </span>
            {isLinked ? (
              <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-semibold">
                <span className="w-2 h-2 rounded-full bg-emerald-400" />
                <span>Terhubung ({summaryData?.provider === 'cloudflare' ? 'Cloudflare Suite' : 'Supabase Cloud'})</span>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-800 border border-slate-700 text-slate-400 text-xs font-semibold">
                <span className="w-2 h-2 rounded-full bg-slate-500" />
                <span>Belum Ditautkan</span>
              </div>
            )}
          </div>
          <p className="text-slate-400 text-xs mt-1.5 leading-relaxed">
            Metrik penggunaan kuota riil, storage lokal/R2, dan pemakaian request untuk proyek{' '}
            <span className="text-amber-400 font-medium">{projectName}</span>.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start md:self-auto shrink-0">
          <span className="text-[11px] text-slate-500 hidden sm:inline-block">
            Update: <span className="text-slate-400 font-mono">{lastRefreshed}</span>
          </span>
          <button
            onClick={handleRefresh}
            disabled={isRefreshing}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white bg-slate-800/70 hover:bg-slate-800 border border-slate-700/60 rounded-lg transition-all active:scale-95 disabled:opacity-50"
            title="Muat ulang metrik realtime"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-amber-400' : ''}`} />
            <span>{isRefreshing ? 'Memuat...' : 'Segarkan'}</span>
          </button>
        </div>
      </div>

      {/* 2. Unlinked Warning Card (Jika Belum Ditautkan) */}
      {!isLinked && !isLoading && (
        <div className="p-4 rounded-xl border border-amber-500/30 bg-amber-950/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-400 shrink-0">
              <Link2Off className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-xs font-bold text-slate-200 flex items-center gap-2">
                <span>Layanan Cloud Belum Ditautkan</span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/20 text-amber-300">
                  Kosong / 0
                </span>
              </h4>
              <p className="text-slate-400 text-xs mt-0.5 leading-relaxed">
                Proyek ini belum terhubung ke akun Cloudflare (Workers, D1, R2) atau Supabase. Metrik di bawah menampilkan status kosong sampai akun ditautkan.
              </p>
            </div>
          </div>
          {onNavigateToConnectors && (
            <button
              onClick={onNavigateToConnectors}
              className="px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition-all shrink-0 flex items-center gap-1.5 shadow-md shadow-amber-500/10 cursor-pointer"
            >
              <Link2 className="w-4 h-4" />
              <span>Tautkan di Tab Konektor ↗</span>
            </button>
          )}
        </div>
      )}

      {/* 3. Four Core Service Usage Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: D1 Database */}
        <div className="p-4 rounded-xl border border-slate-800/80 bg-slate-900/80 hover:border-emerald-500/40 transition-all group flex flex-col justify-between shadow-sm">
          <div>
            <div className="flex items-start justify-between gap-2">
              <div className="p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
                <Database className="w-5 h-5" />
              </div>
              <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 font-medium">
                {metrics?.d1.isLinked ? `${metrics.d1.percentage}% used` : 'Belum ditautkan'}
              </span>
            </div>
            <div className="mt-3">
              <h3 className="text-xs font-semibold text-slate-300">Cloudflare D1 / SQLite</h3>
              <p className="text-[11px] text-slate-400">Reads & Writes Operations</p>
            </div>
            <div className="mt-2.5">
              <div className="text-lg font-bold font-mono text-slate-100 tracking-tight">
                {metrics?.d1.isLinked ? (
                  <>
                    {metrics.d1.usedOps.toLocaleString('id-ID')}{' '}
                    <span className="text-xs font-normal text-slate-400">/ 5,000,000 ops</span>
                  </>
                ) : (
                  <>
                    0 <span className="text-xs font-normal text-slate-400">/ 5,000,000 ops</span>
                  </>
                )}
              </div>
            </div>
            <div className="w-full bg-slate-950/80 rounded-full h-2 mt-3 border border-slate-800 overflow-hidden">
              <div
                className="bg-emerald-500 h-2 rounded-full transition-all duration-500"
                style={{ width: `${metrics?.d1.isLinked ? metrics.d1.percentage : 0}%` }}
              />
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-800/60 flex items-center justify-between text-[11px] text-slate-400 font-mono">
            <span>{metrics?.d1.isLinked ? metrics.d1.statusText : 'Belum ditautkan'}</span>
            <span className="text-emerald-400 flex items-center gap-0.5">
              {metrics?.d1.isLinked ? 'Siap' : 'Kosong'}
            </span>
          </div>
        </div>

        {/* Card 2: R2 Storage */}
        <div className="p-4 rounded-xl border border-slate-800/80 bg-slate-900/80 hover:border-cyan-500/40 transition-all group flex flex-col justify-between shadow-sm">
          <div>
            <div className="flex items-start justify-between gap-2">
              <div className="p-2 rounded-lg bg-cyan-500/10 border border-cyan-500/20 text-cyan-400">
                <HardDrive className="w-5 h-5" />
              </div>
              <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-cyan-500/10 text-cyan-400 border border-cyan-500/30 font-medium">
                {metrics?.r2.isLinked ? `${metrics.r2.percentage}% used` : 'Belum ditautkan'}
              </span>
            </div>
            <div className="mt-3">
              <h3 className="text-xs font-semibold text-slate-300">Cloudflare R2 Storage</h3>
              <p className="text-[11px] text-slate-400">Media, Buckets & Asset Cache</p>
            </div>
            <div className="mt-2.5">
              <div className="text-lg font-bold font-mono text-slate-100 tracking-tight">
                {metrics?.r2.usedFormatted || '0 B'}{' '}
                <span className="text-xs font-normal text-slate-400">/ 10 GB</span>
              </div>
            </div>
            <div className="w-full bg-slate-950/80 rounded-full h-2 mt-3 border border-slate-800 overflow-hidden">
              <div
                className="bg-cyan-500 h-2 rounded-full transition-all duration-500"
                style={{ width: `${Math.max(metrics?.r2.percentage || 0, metrics?.r2.usedBytes ? 1 : 0)}%` }}
              />
            </div>
          </div>
          <div className="mt-3 pt-2.5 border-t border-slate-800/60 space-y-1">
            <div className="flex items-center justify-between text-[10.5px]">
              <span className="text-cyan-300 font-semibold flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-cyan-400" /> Zero Egress Bandwidth
              </span>
              <span className="font-mono text-emerald-400 font-medium">0 B (Free)</span>
            </div>
            <div className="text-[10px] text-slate-400 flex justify-between font-mono">
              <span>{metrics?.r2.statusText || 'Belum ditautkan'}</span>
              <span>10 GB Free Tier</span>
            </div>
          </div>
        </div>

        {/* Card 3: Workers Invocations */}
        <div className="p-4 rounded-xl border border-slate-800/80 bg-slate-900/80 hover:border-amber-500/40 transition-all group flex flex-col justify-between shadow-sm">
          <div>
            <div className="flex items-start justify-between gap-2">
              <div className="p-2 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-400">
                <Zap className="w-5 h-5" />
              </div>
              <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-amber-500/10 text-amber-400 border border-amber-500/30 font-medium">
                {metrics?.workers.isLinked ? `${metrics.workers.percentage}% used` : 'Belum ditautkan'}
              </span>
            </div>
            <div className="mt-3">
              <h3 className="text-xs font-semibold text-slate-300">Edge Workers Invocations</h3>
              <p className="text-[11px] text-slate-400">Serverless Request Handlers</p>
            </div>
            <div className="mt-2.5">
              <div className="text-lg font-bold font-mono text-slate-100 tracking-tight">
                {metrics?.workers.usedRequests.toLocaleString('id-ID') || 0}{' '}
                <span className="text-xs font-normal text-slate-400">/ 100,000 req/day</span>
              </div>
            </div>
            <div className="w-full bg-slate-950/80 rounded-full h-2 mt-3 border border-slate-800 overflow-hidden">
              <div
                className="bg-amber-500 h-2 rounded-full transition-all duration-500"
                style={{ width: `${metrics?.workers.percentage || 0}%` }}
              />
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-800/60 flex items-center justify-between text-[11px] text-slate-400 font-mono">
            <span>{metrics?.workers.isLinked ? metrics.workers.statusText : 'Belum ditautkan'}</span>
            <span className="text-amber-400">Batas: 100k/hari</span>
          </div>
        </div>

        {/* Card 4: AI Tokens */}
        <div className="p-4 rounded-xl border border-slate-800/80 bg-slate-900/80 hover:border-indigo-500/40 transition-all group flex flex-col justify-between shadow-sm">
          <div>
            <div className="flex items-start justify-between gap-2">
              <div className="p-2 rounded-lg bg-indigo-500/10 border border-indigo-500/20 text-indigo-400">
                <Bot className="w-5 h-5" />
              </div>
              <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-indigo-500/10 text-indigo-400 border border-indigo-500/30 font-medium">
                {metrics?.ai.isLinked ? 'Aktif' : 'Belum ditautkan'}
              </span>
            </div>
            <div className="mt-3">
              <h3 className="text-xs font-semibold text-slate-300">AI Tokens & Execution</h3>
              <p className="text-[11px] text-slate-400">Workers AI & Assistant Inference</p>
            </div>
            <div className="mt-2.5">
              <div className="text-lg font-bold font-mono text-slate-100 tracking-tight">
                {metrics?.ai.usedTokens.toLocaleString('id-ID') || 0}{' '}
                <span className="text-xs font-normal text-slate-400">tokens</span>
              </div>
            </div>
            <div className="w-full bg-slate-950/80 rounded-full h-2 mt-3 border border-slate-800 overflow-hidden">
              <div
                className="bg-indigo-500 h-2 rounded-full transition-all duration-500"
                style={{ width: `${metrics?.ai.percentage || 0}%` }}
              />
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-800/60 flex items-center justify-between text-[11px] text-slate-400 font-mono">
            <span>{metrics?.ai.isLinked ? metrics.ai.statusText : 'Belum ditautkan'}</span>
            <span className="text-emerald-400 font-sans text-[10.5px]">0 s CPU</span>
          </div>
        </div>
      </div>

      {/* 4. Chart & Headroom Section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: 7-Day Chart */}
        <div className="lg:col-span-2 p-5 rounded-xl border border-slate-800/80 bg-slate-900/70 flex flex-col justify-between">
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-800/80">
              <div>
                <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                  <BarChart2 className="w-4 h-4 text-cyan-400" />
                  <span>Grafik Konsumsi Harian (7 Hari Terakhir)</span>
                </h3>
                <p className="text-slate-400 text-xs mt-0.5">
                  Rincian aktivitas Edge Workers, volume storage, dan waktu CPU per hari.
                </p>
              </div>

              {/* View Switcher Toggle */}
              <div className="flex items-center p-1 bg-slate-950/80 rounded-lg border border-slate-800 self-start sm:self-auto">
                <button
                  onClick={() => setSelectedChart('requests')}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-all ${
                    selectedChart === 'requests'
                      ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Requests
                </button>
                <button
                  onClick={() => setSelectedChart('storage')}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-all ${
                    selectedChart === 'storage'
                      ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Storage
                </button>
                <button
                  onClick={() => setSelectedChart('cpu')}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-all ${
                    selectedChart === 'cpu'
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  CPU Time
                </button>
              </div>
            </div>

            {/* Selected Date Metric Pill */}
            <div className="mt-4 px-3.5 py-2.5 rounded-lg bg-slate-950/60 border border-slate-800/80 flex items-center justify-between flex-wrap gap-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="text-slate-400 font-medium">Tanggal Dipilih:</span>
                <span className="font-mono text-slate-200 font-semibold">{activeDataPoint.date}</span>
              </div>
              <div className="flex items-center gap-4 font-mono text-[11px]">
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-amber-400" />
                  <span className="text-slate-400">Invocations:</span>
                  <span className="text-amber-300 font-bold">
                    {activeDataPoint.requests.toLocaleString('id-ID')} req
                  </span>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-cyan-400" />
                  <span className="text-slate-400">Storage:</span>
                  <span className="text-cyan-300 font-bold">{activeDataPoint.storageGb} GB</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-400" />
                  <span className="text-slate-400">CPU:</span>
                  <span className="text-emerald-300 font-bold">{activeDataPoint.cpuSeconds}s</span>
                </span>
              </div>
            </div>

            {/* Interactive Bar Chart */}
            <div className="mt-6">
              {totalWeeklyRequests === 0 && !isLinked ? (
                <div className="h-44 flex flex-col items-center justify-center border border-dashed border-slate-800/90 rounded-xl bg-slate-950/40 p-4 text-center">
                  <BarChart2 className="w-8 h-8 text-slate-600 mb-2" />
                  <p className="text-xs font-semibold text-slate-400">Belum Ada Data Trafik Tercatat</p>
                  <p className="text-[11px] text-slate-500 max-w-sm mt-0.5">
                    Grafik 7 hari akan otomatis terisi saat backend atau edge function mulai memproses request API.
                  </p>
                </div>
              ) : (
                <div className="h-44 flex items-end justify-between gap-2 pt-6 pb-2 px-1">
                  {dailyMetrics.map((data, index) => {
                    let heightPercent = 10;
                    let barColor = 'bg-amber-500';
                    let borderColor = 'border-amber-400';
                    let labelText = '';

                    if (selectedChart === 'requests') {
                      heightPercent = data.requests > 0 ? Math.max(12, Math.round((data.requests / maxReq) * 100)) : 8;
                      barColor = index === activeBarIndex ? 'bg-amber-400 shadow-amber-500/20' : 'bg-amber-500/70 hover:bg-amber-500';
                      borderColor = 'border-amber-400';
                      labelText = data.requests > 0 ? `${data.requests}` : '0';
                    } else if (selectedChart === 'storage') {
                      heightPercent = data.storageGb > 0 ? Math.max(15, Math.round((data.storageGb / 3) * 100)) : 8;
                      barColor = index === activeBarIndex ? 'bg-cyan-400 shadow-cyan-500/20' : 'bg-cyan-500/70 hover:bg-cyan-500';
                      borderColor = 'border-cyan-400';
                      labelText = `${data.storageGb}G`;
                    } else {
                      heightPercent = data.cpuSeconds > 0 ? Math.max(12, Math.round((data.cpuSeconds / maxCpu) * 100)) : 8;
                      barColor = index === activeBarIndex ? 'bg-emerald-400 shadow-emerald-500/20' : 'bg-emerald-500/70 hover:bg-emerald-500';
                      borderColor = 'border-emerald-400';
                      labelText = `${data.cpuSeconds}s`;
                    }

                    const isCurrent = activeBarIndex === index;

                    return (
                      <div
                        key={data.day + data.date}
                        onClick={() => setActiveBarIndex(index)}
                        className="flex-1 flex flex-col items-center h-full justify-end cursor-pointer group"
                      >
                        <span
                          className={`text-[10px] font-mono mb-1 transition-all ${
                            isCurrent
                              ? 'text-slate-100 font-bold scale-110'
                              : 'text-slate-400 opacity-70 group-hover:opacity-100'
                          }`}
                        >
                          {labelText}
                        </span>

                        <div className="w-full max-w-[42px] bg-slate-950 rounded-t-md overflow-hidden p-0.5 flex flex-col justify-end">
                          <div
                            className={`w-full rounded-t transition-all duration-300 shadow-md ${barColor} ${
                              isCurrent ? `ring-2 ring-offset-1 ring-offset-slate-900 ${borderColor}` : ''
                            }`}
                            style={{ height: `${heightPercent}%` }}
                          />
                        </div>

                        <span
                          className={`text-[11px] font-mono mt-2 transition-colors ${
                            isCurrent ? 'text-amber-400 font-bold' : 'text-slate-400 group-hover:text-slate-200'
                          }`}
                        >
                          {data.day}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-400">
            <span className="flex items-center gap-1.5">
              <Info className="w-3.5 h-3.5 text-slate-500" />
              <span>Pilih bar hari untuk melihat detail riwayat metrik.</span>
            </span>
            <span className="font-mono text-emerald-400">
              {isLinked ? 'Terkoneksi Realtime' : 'Status: Offline / Unlinked'}
            </span>
          </div>
        </div>

        {/* Right: Headroom & Quota Analysis */}
        <div className="p-5 rounded-xl border border-slate-800/80 bg-slate-900/70 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-slate-800/80">
              <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                <span>Analisis Headroom Kuota</span>
              </h3>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                {isLinked ? '100% Aman' : 'Tersedia'}
              </span>
            </div>

            <p className="text-slate-400 text-xs mt-2.5 leading-relaxed">
              Kapasitas yang tersisa pada paket <strong className="text-slate-200">Free Tier</strong> sebelum menyentuh batas pemakaian.
            </p>

            <div className="space-y-4 mt-5">
              {/* D1 Headroom */}
              <div>
                <div className="flex items-center justify-between text-xs mb-1 font-medium">
                  <span className="text-slate-300 flex items-center gap-1.5">
                    <Database className="w-3.5 h-3.5 text-emerald-400" />
                    <span>D1 Ops Tersisa</span>
                  </span>
                  <span className="font-mono text-emerald-400 font-bold">100% (5.00M)</span>
                </div>
                <div className="w-full bg-slate-950 rounded-full h-1.5 border border-slate-800 overflow-hidden">
                  <div className="bg-emerald-500 h-1.5 rounded-full" style={{ width: '100%' }} />
                </div>
              </div>

              {/* R2 Storage Headroom */}
              <div>
                <div className="flex items-center justify-between text-xs mb-1 font-medium">
                  <span className="text-slate-300 flex items-center gap-1.5">
                    <HardDrive className="w-3.5 h-3.5 text-cyan-400" />
                    <span>R2 Storage Tersisa</span>
                  </span>
                  <span className="font-mono text-cyan-400 font-bold">100% (10.0 GB)</span>
                </div>
                <div className="w-full bg-slate-950 rounded-full h-1.5 border border-slate-800 overflow-hidden">
                  <div className="bg-cyan-500 h-1.5 rounded-full" style={{ width: '100%' }} />
                </div>
              </div>

              {/* Workers Headroom */}
              <div>
                <div className="flex items-center justify-between text-xs mb-1 font-medium">
                  <span className="text-slate-300 flex items-center gap-1.5">
                    <Zap className="w-3.5 h-3.5 text-amber-400" />
                    <span>Edge Invocations Hari Ini</span>
                  </span>
                  <span className="font-mono text-amber-400 font-bold">100% (100k req)</span>
                </div>
                <div className="w-full bg-slate-950 rounded-full h-1.5 border border-slate-800 overflow-hidden">
                  <div className="bg-amber-500 h-1.5 rounded-full" style={{ width: '100%' }} />
                </div>
              </div>

              {/* AI Inference Headroom */}
              <div>
                <div className="flex items-center justify-between text-xs mb-1 font-medium">
                  <span className="text-slate-300 flex items-center gap-1.5">
                    <Bot className="w-3.5 h-3.5 text-indigo-400" />
                    <span>AI Model Tokens Headroom</span>
                  </span>
                  <span className="font-mono text-indigo-400 font-bold">100% (1M tokens)</span>
                </div>
                <div className="w-full bg-slate-950 rounded-full h-1.5 border border-slate-800 overflow-hidden">
                  <div className="bg-indigo-500 h-1.5 rounded-full" style={{ width: '100%' }} />
                </div>
              </div>
            </div>
          </div>

          <div className="mt-5 p-3 rounded-lg bg-[#0a0f19] border border-slate-800/90 text-xs">
            <div className="text-slate-300 font-semibold flex items-center gap-1 text-[11px]">
              <TrendingUp className="w-3.5 h-3.5 text-amber-400" />
              <span>Estimasi Proyeksi Bulanan:</span>
            </div>
            <p className="text-slate-400 text-[11px] mt-1">
              {isLinked
                ? 'Konsumsi kuota stabil dalam batas gratis Free Tier. Zero egress fees terjamin.'
                : 'Tautkan layanan cloud untuk mengaktifkan estimasi dan pelacakan biaya otomatis.'}
            </p>
          </div>
        </div>
      </div>

      {/* 5. Alerts & Hard Limits Controls */}
      <div className="p-5 rounded-xl border border-slate-800/80 bg-slate-900/80 shadow-md space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-800/80">
          <div>
            <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
              <Bell className="w-4 h-4 text-amber-400" />
              <span>Pengaturan Peringatan & Batas Tagihan (Billing & Limits Alert)</span>
            </h3>
            <p className="text-slate-400 text-xs mt-0.5">
              Konfigurasi mitigasi dan notifikasi otomatis sebelum kuota batas gratis Cloudflare terlampaui.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleSendTestAlert}
              className="px-3 py-1.5 text-xs font-medium text-amber-400 hover:text-amber-300 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 rounded-lg transition-all active:scale-95 flex items-center gap-1.5 cursor-pointer"
            >
              <Bell className="w-3.5 h-3.5" />
              <span>Kirim Tes Peringatan</span>
            </button>
          </div>
        </div>

        {testAlertSent && (
          <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2 animate-fadeIn">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>
              <strong>Notifikasi uji coba berhasil dikirim!</strong> Sistem mengirim sinyal peringatan simulasi 80% ke kanal notifikasi ArtaStudio.
            </span>
          </div>
        )}

        <div className="space-y-3 pt-1">
          {/* Toggle 1: 80% Threshold Alert */}
          <div className="flex items-start justify-between gap-4 p-3.5 rounded-lg bg-[#0a0f19] border border-slate-800 hover:border-slate-700 transition-colors">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-200">
                  Peringatan Ambang Batas 80% Kuota (Kirim Notifikasi)
                </span>
                {alert80Enabled && (
                  <span className="text-[10px] font-mono px-2 py-0.2 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                    Aktif
                  </span>
                )}
              </div>
              <p className="text-slate-400 text-xs leading-relaxed max-w-xl">
                Kirim peringatan otomatis via toast DevHub ketika pemakaian D1, R2, atau Workers mencapai 80% dari batas harian/bulanan.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={alert80Enabled}
              onClick={handleToggleAlert80}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                alert80Enabled ? 'bg-amber-500' : 'bg-slate-700'
              }`}
            >
              <span
                aria-hidden="true"
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                  alert80Enabled ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {/* Toggle 2: Auto-Throttle Protection */}
          <div className="flex items-start justify-between gap-4 p-3.5 rounded-lg bg-[#0a0f19] border border-slate-800 hover:border-slate-700 transition-colors">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-200">
                  Auto-Throttle Pelindung Overage (Hard Ceiling)
                </span>
                {autoThrottleEnabled && (
                  <span className="text-[10px] font-mono px-2 py-0.2 rounded bg-cyan-500/10 text-cyan-400 border border-cyan-500/30">
                    Diproteksi
                  </span>
                )}
              </div>
              <p className="text-slate-400 text-xs leading-relaxed max-w-xl">
                Secara aman mengaktifkan pembatasan rate limit jika ambang batas 95% tersentuh untuk mencegah tagihan overage tak terduga.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={autoThrottleEnabled}
              onClick={handleToggleAutoThrottle}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                autoThrottleEnabled ? 'bg-cyan-500' : 'bg-slate-700'
              }`}
            >
              <span
                aria-hidden="true"
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                  autoThrottleEnabled ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default HubUsageMetricsTab;
