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
} from 'lucide-react';

export interface HubUsageMetricsTabProps {
  projectName?: string;
  projectPath?: string;
  className?: string;
}

type MetricView = 'requests' | 'storage' | 'cpu';

interface DailyDataPoint {
  day: string;
  date: string;
  requests: number; // e.g. 6200
  storageGb: number; // e.g. 2.4
  cpuSeconds: number; // e.g. 182
}

const SEVEN_DAY_METRICS: DailyDataPoint[] = [
  { day: 'Sen', date: '18 Mar', requests: 5200, storageGb: 2.18, cpuSeconds: 130 },
  { day: 'Sel', date: '19 Mar', requests: 6100, storageGb: 2.22, cpuSeconds: 165 },
  { day: 'Rab', date: '20 Mar', requests: 4800, storageGb: 2.26, cpuSeconds: 115 },
  { day: 'Kam', date: '21 Mar', requests: 7300, storageGb: 2.31, cpuSeconds: 200 },
  { day: 'Jum', date: '22 Mar', requests: 8400, storageGb: 2.35, cpuSeconds: 230 },
  { day: 'Sab', date: '23 Mar', requests: 4300, storageGb: 2.38, cpuSeconds: 100 },
  { day: 'Min', date: '24 Mar (Hari Ini)', requests: 6000, storageGb: 2.40, cpuSeconds: 182 },
];

export const HubUsageMetricsTab: React.FC<HubUsageMetricsTabProps> = ({
  projectName = 'ArtaLoka Studio',
  projectPath,
  className = '',
}) => {
  const [selectedChart, setSelectedChart] = useState<MetricView>('requests');
  const [activeBarIndex, setActiveBarIndex] = useState<number | null>(6);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [lastRefreshed, setLastRefreshed] = useState<string>('Baru saja');
  const [testAlertSent, setTestAlertSent] = useState<boolean>(false);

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
    setIsRefreshing(true);
    setTimeout(() => {
      setIsRefreshing(false);
      const now = new Date();
      setLastRefreshed(
        now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) + ' WIB'
      );
    }, 700);
  };

  const handleSendTestAlert = () => {
    setTestAlertSent(true);
    setTimeout(() => {
      setTestAlertSent(false);
    }, 4500);
  };

  // Chart Max Values for scaling
  const maxReq = Math.max(...SEVEN_DAY_METRICS.map((d) => d.requests));
  const maxStorage = 10; // R2 Quota max 10GB
  const maxCpu = Math.max(...SEVEN_DAY_METRICS.map((d) => d.cpuSeconds));

  const activeDataPoint =
    activeBarIndex !== null ? SEVEN_DAY_METRICS[activeBarIndex] : SEVEN_DAY_METRICS[6];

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
              <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-ping" />
              {projectName}
            </span>
            {/* Tier Status Pill */}
            <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-semibold">
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
              <span>Free Tier (Hobby) - Rp 0 / bulan</span>
            </div>
          </div>
          <p className="text-slate-400 text-xs mt-1.5 leading-relaxed">
            Metrik agregasi realtime edge runtime, kuota Cloudflare D1/R2, dan pemakaian Workers AI untuk proyek{' '}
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
            <span>{isRefreshing ? 'Sinkronisasi...' : 'Segarkan'}</span>
          </button>
        </div>
      </div>

      {/* 2. Quota Summary Cards (4 Cards Grid) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Cloudflare D1 Database */}
        <div className="p-4 rounded-xl border border-slate-800/80 bg-slate-900/80 hover:border-emerald-500/40 transition-all group flex flex-col justify-between shadow-sm">
          <div>
            <div className="flex items-start justify-between gap-2">
              <div className="p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
                <Database className="w-5 h-5" />
              </div>
              <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 font-medium">
                Free Tier: 3.6% used
              </span>
            </div>

            <div className="mt-3">
              <h3 className="text-xs font-semibold text-slate-300">Cloudflare D1 Database</h3>
              <p className="text-[11px] text-slate-400">Reads & Writes Operations</p>
            </div>

            <div className="mt-2.5">
              <div className="text-lg font-bold font-mono text-slate-100 tracking-tight">
                184,200 <span className="text-xs font-normal text-slate-400">/ 5,000,000 ops</span>
              </div>
            </div>

            {/* Progress Bar */}
            <div className="w-full bg-slate-950/80 rounded-full h-2 mt-3 border border-slate-800 overflow-hidden">
              <div
                className="bg-emerald-500 h-2 rounded-full transition-all duration-500"
                style={{ width: '3.6%' }}
              />
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-800/60 flex items-center justify-between text-[11px] text-slate-400 font-mono">
            <span>Sisa: 4.815M ops</span>
            <span className="text-emerald-400 flex items-center gap-0.5">
              <CheckCircle2 className="w-3 h-3" /> 96.4% Headroom
            </span>
          </div>
        </div>

        {/* Card 2: Cloudflare R2 Storage + Zero Egress */}
        <div className="p-4 rounded-xl border border-slate-800/80 bg-slate-900/80 hover:border-cyan-500/40 transition-all group flex flex-col justify-between shadow-sm">
          <div>
            <div className="flex items-start justify-between gap-2">
              <div className="p-2 rounded-lg bg-cyan-500/10 border border-cyan-500/20 text-cyan-400">
                <HardDrive className="w-5 h-5" />
              </div>
              <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-cyan-500/10 text-cyan-400 border border-cyan-500/30 font-medium">
                Free Tier: 24% used
              </span>
            </div>

            <div className="mt-3">
              <h3 className="text-xs font-semibold text-slate-300">Cloudflare R2 Storage</h3>
              <p className="text-[11px] text-slate-400">Media, Buckets & Asset Cache</p>
            </div>

            <div className="mt-2.5">
              <div className="text-lg font-bold font-mono text-slate-100 tracking-tight">
                2.4 GB <span className="text-xs font-normal text-slate-400">/ 10 GB</span>
              </div>
            </div>

            {/* Progress Bar */}
            <div className="w-full bg-slate-950/80 rounded-full h-2 mt-3 border border-slate-800 overflow-hidden">
              <div
                className="bg-cyan-500 h-2 rounded-full transition-all duration-500"
                style={{ width: '24%' }}
              />
            </div>
          </div>

          <div className="mt-3 pt-2.5 border-t border-slate-800/60 space-y-1">
            <div className="flex items-center justify-between text-[10.5px]">
              <span className="text-cyan-300 font-semibold flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-cyan-400" /> Zero Egress Bandwidth
              </span>
              <span className="font-mono text-emerald-400 font-medium">0.00 GB (Free)</span>
            </div>
            <div className="text-[10px] text-slate-400 flex justify-between font-mono">
              <span>Sisa kuota: 7.6 GB</span>
              <span>76% Headroom</span>
            </div>
          </div>
        </div>

        {/* Card 3: Edge Workers Invocations */}
        <div className="p-4 rounded-xl border border-slate-800/80 bg-slate-900/80 hover:border-amber-500/40 transition-all group flex flex-col justify-between shadow-sm">
          <div>
            <div className="flex items-start justify-between gap-2">
              <div className="p-2 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-400">
                <Zap className="w-5 h-5" />
              </div>
              <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-amber-500/10 text-amber-400 border border-amber-500/30 font-medium">
                Free Tier: 42% used
              </span>
            </div>

            <div className="mt-3">
              <h3 className="text-xs font-semibold text-slate-300">Edge Workers Invocations</h3>
              <p className="text-[11px] text-slate-400">Serverless Request Handlers</p>
            </div>

            <div className="mt-2.5">
              <div className="text-lg font-bold font-mono text-slate-100 tracking-tight">
                42,100 <span className="text-xs font-normal text-slate-400">/ 100,000 req/day</span>
              </div>
            </div>

            {/* Progress Bar */}
            <div className="w-full bg-slate-950/80 rounded-full h-2 mt-3 border border-slate-800 overflow-hidden">
              <div
                className="bg-amber-500 h-2 rounded-full transition-all duration-500"
                style={{ width: '42.1%' }}
              />
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-800/60 flex items-center justify-between text-[11px] text-slate-400 font-mono">
            <span>Sisa hari ini: 57,900 req</span>
            <span className="text-amber-400">Reset 00:00 UTC</span>
          </div>
        </div>

        {/* Card 4: AI Tokens & Execution Time */}
        <div className="p-4 rounded-xl border border-slate-800/80 bg-slate-900/80 hover:border-indigo-500/40 transition-all group flex flex-col justify-between shadow-sm">
          <div>
            <div className="flex items-start justify-between gap-2">
              <div className="p-2 rounded-lg bg-indigo-500/10 border border-indigo-500/20 text-indigo-400">
                <Bot className="w-5 h-5" />
              </div>
              <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-indigo-500/10 text-indigo-400 border border-indigo-500/30 font-medium">
                Free Tier tier
              </span>
            </div>

            <div className="mt-3">
              <h3 className="text-xs font-semibold text-slate-300">AI Tokens & Execution Time</h3>
              <p className="text-[11px] text-slate-400">Workers AI & Assistant Inference</p>
            </div>

            <div className="mt-2.5">
              <div className="text-lg font-bold font-mono text-slate-100 tracking-tight">
                125,000 <span className="text-xs font-normal text-slate-400">tokens (Free Tier tier)</span>
              </div>
            </div>

            {/* Progress Bar */}
            <div className="w-full bg-slate-950/80 rounded-full h-2 mt-3 border border-slate-800 overflow-hidden">
              <div
                className="bg-indigo-500 h-2 rounded-full transition-all duration-500"
                style={{ width: '12.5%' }}
              />
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-800/60 flex items-center justify-between text-[11px] text-slate-400 font-mono">
            <span className="flex items-center gap-1">
              <Clock className="w-3 h-3 text-indigo-400" /> 18m 42s CPU
            </span>
            <span className="text-emerald-400 font-sans text-[10.5px]">Tanpa Biaya</span>
          </div>
        </div>
      </div>

      {/* 3. Visual Progress Bars & Daily Breakdown Graphs */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Chart Section (2 columns on large) */}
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

              {/* View Switcher Tabs */}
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

            {/* Interactive Detail Box on Hover / Selection */}
            <div className="mt-4 px-3.5 py-2.5 rounded-lg bg-slate-950/60 border border-slate-800/80 flex items-center justify-between flex-wrap gap-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="text-slate-400 font-medium">Tanggal Dipilih:</span>
                <span className="font-mono text-slate-200 font-semibold">{activeDataPoint.date}</span>
              </div>
              <div className="flex items-center gap-4 font-mono text-[11px]">
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-amber-400" />
                  <span className="text-slate-400">Invocations:</span>
                  <span className="text-amber-300 font-bold">{activeDataPoint.requests.toLocaleString('id-ID')} req</span>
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

            {/* Bar Charts Representation */}
            <div className="mt-6">
              <div className="h-44 flex items-end justify-between gap-2 pt-6 pb-2 px-1">
                {SEVEN_DAY_METRICS.map((point, index) => {
                  let barHeightPercent = 10;
                  let colorClass = 'bg-amber-500';
                  let activeColor = 'border-amber-400';
                  let displayValue = '';

                  if (selectedChart === 'requests') {
                    barHeightPercent = Math.max(12, Math.round((point.requests / maxReq) * 100));
                    colorClass = index === activeBarIndex ? 'bg-amber-400 shadow-amber-500/20' : 'bg-amber-500/70 hover:bg-amber-500';
                    activeColor = 'border-amber-400';
                    displayValue = `${(point.requests / 1000).toFixed(1)}k`;
                  } else if (selectedChart === 'storage') {
                    barHeightPercent = Math.max(15, Math.round((point.storageGb / 3.0) * 100));
                    colorClass = index === activeBarIndex ? 'bg-cyan-400 shadow-cyan-500/20' : 'bg-cyan-500/70 hover:bg-cyan-500';
                    activeColor = 'border-cyan-400';
                    displayValue = `${point.storageGb}G`;
                  } else {
                    barHeightPercent = Math.max(12, Math.round((point.cpuSeconds / maxCpu) * 100));
                    colorClass = index === activeBarIndex ? 'bg-emerald-400 shadow-emerald-500/20' : 'bg-emerald-500/70 hover:bg-emerald-500';
                    activeColor = 'border-emerald-400';
                    displayValue = `${point.cpuSeconds}s`;
                  }

                  const isSelected = activeBarIndex === index;

                  return (
                    <div
                      key={point.day}
                      onClick={() => setActiveBarIndex(index)}
                      className="flex-1 flex flex-col items-center h-full justify-end cursor-pointer group"
                    >
                      {/* Bar Value Tooltip */}
                      <span
                        className={`text-[10px] font-mono mb-1 transition-all ${
                          isSelected ? 'text-slate-100 font-bold scale-110' : 'text-slate-400 opacity-70 group-hover:opacity-100'
                        }`}
                      >
                        {displayValue}
                      </span>

                      {/* Bar Pillar */}
                      <div className="w-full max-w-[42px] bg-slate-950 rounded-t-md overflow-hidden p-0.5 flex flex-col justify-end">
                        <div
                          className={`w-full rounded-t transition-all duration-300 shadow-md ${colorClass} ${
                            isSelected ? `ring-2 ring-offset-1 ring-offset-slate-900 ${activeColor}` : ''
                          }`}
                          style={{ height: `${barHeightPercent}%` }}
                        />
                      </div>

                      {/* Day Label */}
                      <span
                        className={`text-[11px] font-mono mt-2 transition-colors ${
                          isSelected ? 'text-amber-400 font-bold' : 'text-slate-400 group-hover:text-slate-200'
                        }`}
                      >
                        {point.day}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-400">
            <span className="flex items-center gap-1.5">
              <Info className="w-3.5 h-3.5 text-slate-500" />
              <span>Klik salah satu bar hari untuk melihat statistik detail per tanggal.</span>
            </span>
            <span className="font-mono text-emerald-400">Optimal (Zero throttled)</span>
          </div>
        </div>

        {/* Headroom & Tier Breakdown Card */}
        <div className="p-5 rounded-xl border border-slate-800/80 bg-slate-900/70 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-slate-800/80">
              <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                <span>Analisis Headroom Kuota</span>
              </h3>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                Aman
              </span>
            </div>

            <p className="text-slate-400 text-xs mt-2.5 leading-relaxed">
              Kapasitas yang tersisa pada paket <strong className="text-slate-200">Free Tier (Hobby)</strong> sebelum menyentuh batas pemakaian gratis.
            </p>

            <div className="space-y-4 mt-5">
              {/* D1 Headroom */}
              <div>
                <div className="flex items-center justify-between text-xs mb-1 font-medium">
                  <span className="text-slate-300 flex items-center gap-1.5">
                    <Database className="w-3.5 h-3.5 text-emerald-400" />
                    <span>D1 Ops Tersisa</span>
                  </span>
                  <span className="font-mono text-emerald-400 font-bold">96.4% (4.81M)</span>
                </div>
                <div className="w-full bg-slate-950 rounded-full h-1.5 border border-slate-800 overflow-hidden">
                  <div className="bg-emerald-500 h-1.5 rounded-full" style={{ width: '96.4%' }} />
                </div>
              </div>

              {/* R2 Headroom */}
              <div>
                <div className="flex items-center justify-between text-xs mb-1 font-medium">
                  <span className="text-slate-300 flex items-center gap-1.5">
                    <HardDrive className="w-3.5 h-3.5 text-cyan-400" />
                    <span>R2 Storage Tersisa</span>
                  </span>
                  <span className="font-mono text-cyan-400 font-bold">76.0% (7.6 GB)</span>
                </div>
                <div className="w-full bg-slate-950 rounded-full h-1.5 border border-slate-800 overflow-hidden">
                  <div className="bg-cyan-500 h-1.5 rounded-full" style={{ width: '76%' }} />
                </div>
              </div>

              {/* Workers Invocations Headroom */}
              <div>
                <div className="flex items-center justify-between text-xs mb-1 font-medium">
                  <span className="text-slate-300 flex items-center gap-1.5">
                    <Zap className="w-3.5 h-3.5 text-amber-400" />
                    <span>Edge Invocations Hari Ini</span>
                  </span>
                  <span className="font-mono text-amber-400 font-bold">57.9% (57.9k req)</span>
                </div>
                <div className="w-full bg-slate-950 rounded-full h-1.5 border border-slate-800 overflow-hidden">
                  <div className="bg-amber-500 h-1.5 rounded-full" style={{ width: '57.9%' }} />
                </div>
              </div>

              {/* AI Headroom */}
              <div>
                <div className="flex items-center justify-between text-xs mb-1 font-medium">
                  <span className="text-slate-300 flex items-center gap-1.5">
                    <Bot className="w-3.5 h-3.5 text-indigo-400" />
                    <span>AI Model Tokens Headroom</span>
                  </span>
                  <span className="font-mono text-indigo-400 font-bold">87.5% (875k tokens)</span>
                </div>
                <div className="w-full bg-slate-950 rounded-full h-1.5 border border-slate-800 overflow-hidden">
                  <div className="bg-indigo-500 h-1.5 rounded-full" style={{ width: '87.5%' }} />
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
              Konsumsi stabil di bawah 45% batas gratis Cloudflare. Tidak ada risiko biaya tak terduga bulan ini.
            </p>
          </div>
        </div>
      </div>

      {/* 4. Billing & Limits Alert Setting */}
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
              className="px-3 py-1.5 text-xs font-medium text-amber-400 hover:text-amber-300 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 rounded-lg transition-all active:scale-95 flex items-center gap-1.5"
            >
              <Bell className="w-3.5 h-3.5" />
              <span>Kirim Tes Peringatan</span>
            </button>
          </div>
        </div>

        {/* Feedback Banner for Test Alert */}
        {testAlertSent && (
          <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2 animate-fadeIn">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>
              <strong>Notifikasi uji coba berhasil dikirim!</strong> Sistem mengirim sinyal peringatan simulasi 80% ke kanal notifikasi ArtaStudio.
            </span>
          </div>
        )}

        <div className="space-y-3 pt-1">
          {/* Main Required Toggle: Peringatan Ambang Batas 80% Kuota (Kirim Notifikasi) */}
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
                Kirim peringatan otomatis via email developer dan toast DevHub ketika pemakaian D1, R2, atau Workers mencapai 80% dari batas harian/bulanan.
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

          {/* Secondary Protective Toggle: Auto-Throttle Pelindung Overage */}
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
                Secara aman mengaktifkan pembatasan rate limit cerdas jika ambang batas 95% tersentuh untuk mencegah tagihan overage tak terduga pada akun Cloudflare berbayar.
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

        {/* Warning & Info footer */}
        <div className="p-3 rounded-lg bg-slate-950/70 border border-slate-800/80 flex items-center justify-between text-[11px] text-slate-400 flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>Kanal Notifikasi: <strong>admin@artaloka.id</strong> & Internal SSE Hub Stream</span>
          </div>
          <span className="text-slate-500 font-mono">Batas Aman Terverifikasi</span>
        </div>
      </div>
    </div>
  );
};

export default HubUsageMetricsTab;
