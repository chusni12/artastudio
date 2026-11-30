import React, { useEffect, useRef, useState } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import '@xterm/xterm/css/xterm.css';
import '@xterm/xterm/css/xterm.css?inline';
import type { WorkerOrchestrationState, WorkerOrchestrationStatus } from '../../../shared/types';
import { SkriptEditorModal } from './SkriptEditorModal';

interface UniversalAgentTerminalProps {
  projectPath: string;
  projectName: string;
  wsConnected: boolean;
}

interface TerminalInstance {
  term: Terminal;
  fitAddon: FitAddon;
  element: HTMLDivElement;
  lastCols?: number;
  lastRows?: number;
}

export const UniversalAgentTerminal: React.FC<UniversalAgentTerminalProps> = ({
  projectPath,
  projectName,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const wsRef = useRef<WebSocket | null>(null);

  // Active Role Tab: 'thinker' (Pemikir) | 'worker_1' | 'worker_2' ...
  const [activeRoleId, setActiveRoleId] = useState<string>('thinker');
  // List of spawned worker IDs
  const [workers, setWorkers] = useState<number[]>([1]);
  const [workerStatuses, setWorkerStatuses] = useState<Record<number, WorkerOrchestrationState>>({});

  // Skript Editor & Delegasi Worker Modal States
  const [isSkriptModalOpen, setIsSkriptModalOpen] = useState(false);
  const [isDelegateModalOpen, setIsDelegateModalOpen] = useState(false);
  const [delegateWorkerId, setDelegateWorkerId] = useState<number>(1);
  const [delegateAgent, setDelegateAgent] = useState<string>('agy');
  const [delegateTask, setDelegateTask] = useState<string>('');
  const [isDispatching, setIsDispatching] = useState(false);
  const [dispatchError, setDispatchError] = useState<string | null>(null);

  // Map of client-side terminal instances per session: sessionId -> { term, fitAddon, element }
  const terminalInstances = useRef<Map<string, TerminalInstance>>(new Map());

  // Max workers limit from settings (1 - 32, default 32)
  const maxWorkers = (() => {
    try {
      const stored = localStorage.getItem('artastudio_max_workers');
      return stored ? Math.min(Math.max(parseInt(stored, 10), 1), 32) : 32;
    } catch {
      return 32;
    }
  })();

  // Current session ID based on active project & role
  const projectKey = (projectPath || 'default').replace(/[^a-zA-Z0-9_-]/g, '_');
  const currentSessionId = `${projectKey}__${activeRoleId}`;
  const currentSessionIdRef = useRef<string>(currentSessionId);
  currentSessionIdRef.current = currentSessionId;
  const projectPathRef = useRef<string>(projectPath);
  projectPathRef.current = projectPath;
  const projectKeyRef = useRef<string>(projectKey);
  projectKeyRef.current = projectKey;

  // Setup WebSocket connection (Persisten tunggal untuk terminal)
  useEffect(() => {
    const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${wsProtocol}//${window.location.hostname}:4000`;
    const socket = new WebSocket(wsUrl);
    wsRef.current = socket;

    socket.onopen = () => {
      // Inisialisasi seluruh sesi yang sudah ada di frontend ke backend secara paralel
      terminalInstances.current.forEach((_inst, sId) => {
        initSessionOnServer(sId);
      });
      // Pastikan sesi aktif saat ini diinisialisasi jika belum terdaftar
      if (!terminalInstances.current.has(currentSessionIdRef.current)) {
        initSessionOnServer(currentSessionIdRef.current);
      }
    };

    socket.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data);
        if (payload.channel === 'terminal') {
          if (payload.event === 'worker:spawn' && payload.data) {
            const { projectKey: evtKey, projectPath: evtPath, workerId } = payload.data as {
              projectKey?: string;
              projectPath?: string;
              workerId?: number;
            };
            const matchesProject =
              evtKey === projectKeyRef.current || evtPath === projectPathRef.current;
            if (matchesProject && typeof workerId === 'number' && workerId >= 1 && workerId <= 32) {
              setWorkers((prev) =>
                prev.includes(workerId) ? prev : [...prev, workerId].sort((a, b) => a - b)
              );
              setWorkerStatuses((prev) => ({ ...prev, [workerId]: 'working' }));
              const targetWorkerSess = `${projectKeyRef.current}__worker_${workerId}`;
              getOrCreateTerminal(targetWorkerSess, evtPath || projectPathRef.current);
            }
            return;
          }

          if (payload.event === 'worker:report' && payload.data) {
            const { projectKey: evtKey, projectPath: evtPath, workerId, status } = payload.data as {
              projectKey?: string;
              projectPath?: string;
              workerId?: number;
              status?: WorkerOrchestrationState;
            };
            const matchesProject =
              evtKey === projectKeyRef.current || evtPath === projectPathRef.current;
            if (matchesProject && typeof workerId === 'number' && workerId >= 1 && workerId <= 32) {
              setWorkers((prev) =>
                prev.includes(workerId) ? prev : [...prev, workerId].sort((a, b) => a - b)
              );
              setWorkerStatuses((prev) => ({
                ...prev,
                [workerId]: status || 'done',
              }));
            }
            return;
          }

          const targetSessId = payload.sessionId || currentSessionIdRef.current;
          const inst = terminalInstances.current.get(targetSessId);

          if (payload.event === 'output' && payload.data) {
            if (inst) {
              inst.term.write(payload.data);
            }
          } else if (payload.event === 'exit') {
            if (inst) {
              inst.term.write(`\r\n\x1b[90m[Proses shell keluar dengan kode: ${payload.code}]\x1b[0m\r\n`);
            }
          }
        }
      } catch {
        // Abaikan pesan non-JSON agar tidak merusak tampilan terminal
      }
    };

    // Listener custom event untuk menerima prompt dari modal (Perbaiki Otomatis / Fix Semua / Start Server)
    const handleCustomTerminalInput = (e: Event) => {
      const customEvent = e as CustomEvent<{ text: string }>;
      if (customEvent.detail && customEvent.detail.text) {
        const textToSend = customEvent.detail.text;
        if (socket.readyState === WebSocket.OPEN) {
          socket.send(
            JSON.stringify({
              channel: 'terminal',
              action: 'input',
              sessionId: currentSessionIdRef.current,
              data: `${textToSend}\r`,
            })
          );
          const activeInst = terminalInstances.current.get(currentSessionIdRef.current);
          activeInst?.term.focus();
        }
      }
    };

    window.addEventListener('artastudio:terminal:input', handleCustomTerminalInput);

    return () => {
      window.removeEventListener('artastudio:terminal:input', handleCustomTerminalInput);
      socket.close();
    };
  }, []);

  // Helper untuk membuat atau mengambil instance xterm terisolasi per sesi
  const getOrCreateTerminal = (sessId: string, pPath: string): TerminalInstance => {
    const existing = terminalInstances.current.get(sessId);
    if (existing) return existing;

    const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;

    const termDiv = document.createElement('div');
    termDiv.className = 'w-full h-full flex flex-col flex-1 min-w-0 min-h-0';
    termDiv.style.display = 'none'; // Sembunyikan jika tidak aktif
    containerRef.current?.appendChild(termDiv);

    const term = new Terminal({
      cursorBlink: true,
      cursorStyle: 'block',
      fontSize: isMobile ? 11 : 13,
      lineHeight: 1.2,
      letterSpacing: 0,
      fontFamily: '"JetBrains Mono", Menlo, Monaco, Consolas, "Courier New", monospace',
      allowProposedApi: true,
      convertEol: false,
      scrollback: 10000,
      smoothScrollDuration: 100,
      scrollSensitivity: 2,
      fastScrollSensitivity: 5,
      theme: {
        background: '#0a0f19',
        foreground: '#f1f5f9',
        cursor: '#f59e0b',
        cursorAccent: '#0a0f19',
        selectionBackground: 'rgba(245, 158, 11, 0.3)',
        black: '#0a0f19',
        red: '#ef4444',
        green: '#10b981',
        yellow: '#f59e0b',
        blue: '#3b82f6',
        magenta: '#8b5cf6',
        cyan: '#06b6d4',
        white: '#ffffff',
      },
    });

    const fitAddon = new FitAddon();
    term.loadAddon(fitAddon);
    term.open(termDiv);

    // Keyboard Input dari Browser ➔ Kirim ke PTY Backend
    term.onData((data) => {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            channel: 'terminal',
            action: 'input',
            sessionId: sessId,
            data,
          })
        );
      }
    });

    // Dukungan scroll roda mouse (Wheel/Trackpad) untuk Desktop/Laptop
    const handleWheel = (e: WheelEvent) => {
      // Cegah browser mengabaikan wheel karena container luar overflow:hidden
      e.preventDefault();
      e.stopPropagation();

      const isAltBuffer = term.buffer.active.type === 'alternate';
      const isMouseTracking = term.modes.mouseTrackingMode !== 'none';
      const isTUI = isAltBuffer || isMouseTracking;

      if (!isTUI) {
        // Mode buffer shell normal (bash / output riwayat log): Gulirkan xterm lines
        const lines = Math.round(e.deltaY / 20) || (e.deltaY < 0 ? -1 : 1);
        term.scrollLines(lines);
      } else {
        // Mode TUI interaktif (OpenCode / agy): Kirim PageUp / PageDown
        const key = e.deltaY < 0 ? '\x1b[5~' : '\x1b[6~';
        if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
          wsRef.current.send(
            JSON.stringify({
              channel: 'terminal',
              action: 'input',
              sessionId: sessId,
              data: key,
            })
          );
        }
      }
    };
    termDiv.addEventListener('wheel', handleWheel, { passive: false });

    // Dukungan scroll sentuh untuk HP Android / Touch Screen
    let touchStartY = 0;
    termDiv.addEventListener(
      'touchstart',
      (e) => {
        if (e.touches.length === 1) {
          touchStartY = e.touches[0].clientY;
        }
      },
      { passive: true }
    );

    termDiv.addEventListener(
      'touchmove',
      (e) => {
        if (e.touches.length === 1) {
          const touchY = e.touches[0].clientY;
          const diff = touchStartY - touchY;

          if (Math.abs(diff) > 16) {
            const lines = Math.round(diff / 16);
            const isAltBuffer = term.buffer.active.type === 'alternate';
            const isMouseTracking = term.modes.mouseTrackingMode !== 'none';
            const isTUI = isAltBuffer || isMouseTracking;

            if (isTUI) {
              // Di TUI (seperti opencode/agy): Kirim PageUp / PageDown
              const key = lines > 0 ? '\x1b[6~' : '\x1b[5~';
              if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
                wsRef.current.send(
                  JSON.stringify({
                    channel: 'terminal',
                    action: 'input',
                    sessionId: sessId,
                    data: key,
                  })
                );
              }
            } else {
              // Di buffer terminal biasa: Gulir halaman ke atas/bawah
              term.scrollLines(lines);
            }
            touchStartY = touchY;
          }
        }
      },
      { passive: true }
    );

    const instance: TerminalInstance = { term, fitAddon, element: termDiv };
    terminalInstances.current.set(sessId, instance);

    initSessionOnServer(sessId, pPath);

    return instance;
  };

  // Helper untuk melakukan auto-fit responsif dan sync resize ke backend
  const triggerFit = (inst: TerminalInstance, sId: string, force = false) => {
    try {
      if (!inst.element || inst.element.style.display === 'none') return;
      if (inst.element.clientWidth === 0 || inst.element.clientHeight === 0) return;

      inst.fitAddon.fit();
      const cols = inst.term.cols;
      const rows = inst.term.rows;

      if (!cols || !rows || cols <= 0 || rows <= 0) return;
      if (!force && inst.lastCols === cols && inst.lastRows === rows) {
        return; // Dimensi sama persis, jangan spam SIGWINCH / resize ke PTY
      }
      inst.lastCols = cols;
      inst.lastRows = rows;

      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            channel: 'terminal',
            action: 'resize',
            sessionId: sId,
            cols,
            rows,
          })
        );
      }
    } catch {}
  };

  // Helper untuk mengirim inisialisasi sesi ke backend
  const initSessionOnServer = (sessId: string, pPath?: string) => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    const inst = terminalInstances.current.get(sessId);
    if (inst) triggerFit(inst, sessId, true);
    wsRef.current.send(
      JSON.stringify({
        channel: 'terminal',
        action: 'init',
        sessionId: sessId,
        projectPath: pPath || projectPathRef.current,
        cols: inst?.term.cols || 100,
        rows: inst?.term.rows || 30,
      })
    );
  };

  // Stabilkan font monospace: Begitu webfont JetBrains Mono selesai dimuat browser, hitung ulang grid
  useEffect(() => {
    if (typeof document !== 'undefined' && 'fonts' in document) {
      document.fonts.ready.then(() => {
        terminalInstances.current.forEach((inst, sId) => {
          triggerFit(inst, sId, true);
        });
      });
    }
  }, []);

  // Efek ketika berganti Tab Role atau berganti Proyek
  useEffect(() => {
    if (!containerRef.current) return;

    // Pastikan instance untuk sesi ini sudah ada
    getOrCreateTerminal(currentSessionId, projectPath);

    // Tampilkan elemen terminal aktif, dan sembunyikan semua terminal sesi lain
    terminalInstances.current.forEach((inst, sId) => {
      if (sId === currentSessionId) {
        inst.element.style.display = 'flex';
        // Tunggu satu requestAnimationFrame agar CSS flexbox render ukuran nyata tanpa loncat
        requestAnimationFrame(() => {
          triggerFit(inst, sId, true);
          inst.term.focus();
        });
      } else {
        inst.element.style.display = 'none';
      }
    });
  }, [currentSessionId, projectPath]);

  // Pasang ResizeObserver pada container dengan debounce agar resize tidak membombardir PTY
  useEffect(() => {
    if (!containerRef.current || typeof ResizeObserver === 'undefined') return;

    let resizeTimer: number | undefined;
    const observer = new ResizeObserver(() => {
      if (resizeTimer) window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        const activeInst = terminalInstances.current.get(currentSessionIdRef.current);
        if (activeInst && activeInst.element.style.display !== 'none') {
          triggerFit(activeInst, currentSessionIdRef.current);
        }
      }, 100);
    });

    observer.observe(containerRef.current);
    return () => {
      if (resizeTimer) window.clearTimeout(resizeTimer);
      observer.disconnect();
    };
  }, []);

  // Sinkronkan status worker aktif saat berganti proyek
  useEffect(() => {
    setWorkers([1]);
    setWorkerStatuses({});
    if (!projectPath) return;
    let cancelled = false;
    fetch(`/api/orchestrator/status?projectPath=${encodeURIComponent(projectPath)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled) return;
        if (!data?.success || !Array.isArray(data.workers)) {
          setWorkers([1]);
          setWorkerStatuses({});
          return;
        }
        const statuses: Record<number, WorkerOrchestrationState> = {};
        const spawnedIds: number[] = [];
        for (const w of data.workers as WorkerOrchestrationStatus[]) {
          if (w.workerId >= 1 && w.workerId <= 32) {
            statuses[w.workerId] = w.status;
            spawnedIds.push(w.workerId);
          }
        }
        setWorkerStatuses(statuses);
        setWorkers(Array.from(new Set([1, ...spawnedIds])).sort((a, b) => a - b));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [projectPath]);

  // Handler: Delegasi manual tugas ke Worker 1..32
  const handleManualDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!delegateTask.trim()) {
      setDispatchError('Deskripsi tugas wajib diisi.');
      return;
    }
    setIsDispatching(true);
    setDispatchError(null);
    try {
      const targetWorker = Math.min(Math.max(delegateWorkerId, 1), 32);
      const res = await fetch('/api/orchestrator/dispatch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectPath,
          workerId: targetWorker,
          task: delegateTask.trim(),
          agent: delegateAgent || undefined,
          autoLaunchAgent: Boolean(delegateAgent),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Gagal mengirim tugas ke worker');
      }
      setWorkers((prev) =>
        prev.includes(targetWorker) ? prev : [...prev, targetWorker].sort((a, b) => a - b)
      );
      setWorkerStatuses((prev) => ({ ...prev, [targetWorker]: 'working' }));
      setActiveRoleId(`worker_${targetWorker}`);
      setDelegateTask('');
      setIsDelegateModalOpen(false);
    } catch (err: any) {
      setDispatchError(err?.message || 'Gagal melakukan delegasi');
    } finally {
      setIsDispatching(false);
    }
  };

  // Handler: Tambah Worker Baru
  const handleAddWorker = () => {
    if (workers.length >= maxWorkers) return;
    const nextWorkerId = workers.length > 0 ? Math.max(...workers) + 1 : 1;
    setWorkers((prev) => [...prev, nextWorkerId]);
    setActiveRoleId(`worker_${nextWorkerId}`);
  };

  // Handler: Tutup Worker
  const handleCloseWorker = (wId: number) => {
    if (workers.length <= 1) return;
    const targetSession = `${projectKey}__worker_${wId}`;

    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          channel: 'terminal',
          action: 'kill',
          sessionId: targetSession,
        })
      );
    }

    const inst = terminalInstances.current.get(targetSession);
    if (inst) {
      inst.term.dispose();
      inst.element.remove();
      terminalInstances.current.delete(targetSession);
    }

    setWorkers((prev) => prev.filter((id) => id !== wId));
    if (activeRoleId === `worker_${wId}`) {
      setActiveRoleId('thinker');
    }
  };

  // Fungsi reload/recreate canvas terminal untuk tab aktif secara instan tanpa perlu reload seluruh halaman web
  const reloadActiveTerminal = () => {
    const sId = currentSessionIdRef.current;
    const oldInst = terminalInstances.current.get(sId);
    if (oldInst) {
      try {
        oldInst.term.dispose();
        oldInst.element.remove();
      } catch {}
      terminalInstances.current.delete(sId);
    }
    const newInst = getOrCreateTerminal(sId, projectPath);
    newInst.element.style.display = 'flex';
    requestAnimationFrame(() => {
      triggerFit(newInst, sId, true);
      newInst.term.focus();
    });
  };

  // Helper untuk mengirim perintah langsung dari shortcut dengan auto-reload guard
  const sendCommand = (cmd: string) => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    
    // Kirim command ke shell
    wsRef.current.send(
      JSON.stringify({
        channel: 'terminal',
        action: 'input',
        sessionId: currentSessionId,
        data: `\x03\r\n${cmd}\r\n`,
      })
    );

    // Kirim sinyal Redraw Ctrl+L setelah jeda singkat agar TUI langsung muncul tanpa layar hitam
    setTimeout(() => {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            channel: 'terminal',
            action: 'input',
            sessionId: currentSessionId,
            data: '\x0c',
          })
        );
      }
      terminalInstances.current.get(currentSessionId)?.term.focus();
    }, 400);
  };

  // Helper keyboard touch mobile
  const sendKey = (keyData: string) => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    wsRef.current.send(
      JSON.stringify({
        channel: 'terminal',
        action: 'input',
        sessionId: currentSessionId,
        data: keyData,
      })
    );
    terminalInstances.current.get(currentSessionId)?.term.focus();
  };

  // Helper navigasi scroll serbaguna (mendukung buffer normal & alternate screen TUI seperti opencode)
  const handleScrollAction = (direction: 'up' | 'down') => {
    const inst = terminalInstances.current.get(currentSessionId);
    if (!inst) return;
    const isAltBuffer = inst.term.buffer.active.type === 'alternate';
    const isMouseTracking = inst.term.modes.mouseTrackingMode !== 'none';
    const isTUI = isAltBuffer || isMouseTracking;

    if (isTUI) {
      // Dalam TUI (opencode / agy / less): kirim PageUp / PageDown
      sendKey(direction === 'up' ? '\x1b[5~' : '\x1b[6~');
    } else {
      // Dalam buffer shell biasa: gulir buffer xterm
      inst.term.scrollLines(direction === 'up' ? -12 : 12);
    }
  };

  const handleScrollToEdge = (edge: 'top' | 'bottom') => {
    const inst = terminalInstances.current.get(currentSessionId);
    if (!inst) return;
    const isAltBuffer = inst.term.buffer.active.type === 'alternate';
    const isMouseTracking = inst.term.modes.mouseTrackingMode !== 'none';
    const isTUI = isAltBuffer || isMouseTracking;

    if (isTUI) {
      sendKey(edge === 'top' ? '\x1b[H' : '\x1b[F');
    } else {
      if (edge === 'top') {
        inst.term.scrollToTop();
      } else {
        inst.term.scrollToBottom();
      }
    }
  };

  // State untuk input teks mobile langsung
  const [mobileInputText, setMobileInputText] = useState('');

  const handleMobileSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!mobileInputText) {
      sendKey('\r');
      return;
    }
    sendKey(mobileInputText + '\r');
    setMobileInputText('');
  };

  return (
    <div
      onClick={() => {
        const inst = terminalInstances.current.get(currentSessionId);
        if (inst) {
          inst.term.focus();
          const hiddenTextarea = inst.element.querySelector('textarea');
          if (hiddenTextarea) hiddenTextarea.focus();
        }
      }}
      className="flex-1 flex flex-col bg-[#0a0f19] h-full overflow-hidden select-text cursor-text"
    >
      {/* Orca Dual-Role Tab Header: [✓ Pemikir] & [• Worker 1..32] */}
      <div className="min-h-[40px] h-10 border-b border-slate-800/80 bg-[#090d16] px-2 flex items-center justify-between text-xs shrink-0 select-none gap-2">
        {/* Left: Role Tabs (Horizontally scrollable with no intrusive scrollbar) */}
        <div className="flex-1 min-w-0 overflow-x-auto no-scrollbar flex items-center gap-1 py-1">
          {/* Tab Pemikir (The Thinker / Planner) */}
          <button
            type="button"
            onClick={() => setActiveRoleId('thinker')}
            className={`px-3 py-1.5 text-xs rounded-t-md shrink-0 whitespace-nowrap flex items-center gap-1.5 transition-all cursor-pointer ${
              activeRoleId === 'thinker'
                ? 'bg-[#0a0f19] text-emerald-300 font-bold border-t-2 border-emerald-400 shadow-sm'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/60'
            }`}
            title="Terminal Pemikir (Chat & Perencana Tugas AI)"
          >
            <span className="text-emerald-400 font-black text-sm">✓</span>
            <span>Pemikir</span>
          </button>

          {/* Tabs Worker Pool (The Executors) */}
          {workers.map((wId) => {
            const isSelected = activeRoleId === `worker_${wId}`;
            const wStatus = workerStatuses[wId];
            const dotClass =
              wStatus === 'done'
                ? 'bg-emerald-400'
                : wStatus === 'failed'
                ? 'bg-rose-500'
                : wStatus === 'blocked'
                ? 'bg-amber-500'
                : wStatus === 'working'
                ? 'bg-amber-400 animate-pulse'
                : isSelected
                ? 'bg-emerald-400 animate-pulse'
                : 'bg-slate-500';
            return (
              <div
                key={wId}
                onClick={() => setActiveRoleId(`worker_${wId}`)}
                className={`group/w px-2.5 py-1.5 text-xs rounded-t-md shrink-0 whitespace-nowrap flex items-center gap-1.5 transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-[#0a0f19] text-amber-300 font-bold border-t-2 border-amber-400 shadow-sm'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/60'
                }`}
                title={`Terminal Worker ${wId}${wStatus ? ` (${wStatus.toUpperCase()})` : ' (Eksekutor Kode Bebas)'}`}
              >
                <span className={`w-2 h-2 rounded-full ${dotClass}`} />
                <span>Worker {wId}</span>
                {workers.length > 1 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleCloseWorker(wId);
                    }}
                    className="ml-1 opacity-0 group-hover/w:opacity-100 hover:text-red-400 text-slate-500 p-0.5 rounded text-[10px] transition-opacity"
                    title={`Hentikan Worker ${wId}`}
                  >
                    ✕
                  </button>
                )}
              </div>
            );
          })}

          {/* Button Add Worker (+) up to max limit */}
          {workers.length < maxWorkers && (
            <button
              type="button"
              onClick={handleAddWorker}
              className="px-2 py-1 text-[11px] rounded shrink-0 whitespace-nowrap bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-amber-400 border border-slate-800 hover:border-slate-700 transition-colors cursor-pointer flex items-center gap-1"
              title={`Tambah Worker Eksekutor (Maksimal ${maxWorkers})`}
            >
              <span>+ Worker</span>
            </button>
          )}
        </div>

        {/* Right: Quick CLI launchers & Clear (Pinned, never covered) */}
        <div className="shrink-0 flex items-center gap-1.5 pl-2 border-l border-slate-800/80 bg-[#090d16]">
          {activeRoleId.startsWith('worker') && (
            <div className="hidden sm:flex items-center gap-1 mr-1 text-[10px] font-mono">
              <button
                type="button"
                onClick={() => sendCommand('agy')}
                className="px-1.5 py-0.5 rounded bg-emerald-950/60 text-emerald-400 hover:bg-emerald-900 border border-emerald-800/50"
                title="Jalankan agy di worker ini"
              >
                agy
              </button>
              <button
                type="button"
                onClick={() => sendCommand('opencode')}
                className="px-1.5 py-0.5 rounded bg-amber-950/60 text-amber-400 hover:bg-amber-900 border border-amber-800/50"
                title="Jalankan opencode di worker ini"
              >
                opencode
              </button>
              <button
                type="button"
                onClick={() => sendCommand('commandcode')}
                className="px-1.5 py-0.5 rounded bg-indigo-950/60 text-indigo-400 hover:bg-indigo-900 border border-indigo-800/50"
                title="Jalankan commandcode di worker ini"
              >
                commandcode
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setDispatchError(null);
              setIsDelegateModalOpen(true);
            }}
            className="px-2 py-0.5 rounded text-[10px] bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 font-mono transition-colors flex items-center gap-1 cursor-pointer shrink-0"
            title="Delegasikan tugas langsung ke Worker 1..32"
          >
            <span>⚡ Delegasi</span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setIsSkriptModalOpen(true);
            }}
            className="px-2 py-0.5 rounded text-[10px] bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-slate-700 font-mono transition-colors flex items-center gap-1 cursor-pointer shrink-0"
            title="Kelola aturan Pemikir & 32 Worker (skript.md)"
          >
            <span>📜 Skript</span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              reloadActiveTerminal();
            }}
            className="px-2 py-0.5 rounded text-[10px] bg-slate-800 hover:bg-slate-700 text-amber-300 font-mono transition-colors flex items-center gap-1 cursor-pointer"
            title="Muat Ulang / Segarkan Tampilan Terminal Ini"
          >
            <span>↻</span>
            <span>Reload</span>
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              sendCommand('clear');
            }}
            className="px-2 py-0.5 rounded text-[10px] bg-slate-800 hover:bg-slate-700 text-slate-300 font-mono transition-colors"
            title="Bersihkan Layar Terminal (Ctrl+L)"
          >
            Clear
          </button>

          {/* Quick Scroll Header Buttons */}
          <div className="flex items-center gap-1 border-l border-slate-800/80 pl-1.5 ml-0.5">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleScrollAction('up');
              }}
              className="px-1.5 py-0.5 rounded text-[10px] bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-amber-300 font-mono transition-colors cursor-pointer"
              title="Gulir Layar ke Atas (Page Up / Scroll Up)"
            >
              ▲ Scroll
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleScrollAction('down');
              }}
              className="px-1.5 py-0.5 rounded text-[10px] bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-amber-300 font-mono transition-colors cursor-pointer"
              title="Gulir Layar ke Bawah (Page Down / Scroll Down)"
            >
              ▼
            </button>
          </div>

          <div className="flex items-center gap-1.5 text-[10px] text-emerald-400 font-mono">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>TTY</span>
          </div>
        </div>
      </div>

      {/* Terminal Viewport Multi-Container (Setiap tab punya instance DOM sendiri yang di-show/hide) */}
      <div
        className="flex-1 w-full h-full p-1 sm:p-2 bg-[#0a0f19] overflow-hidden outline-none cursor-text relative flex flex-col"
        ref={containerRef}
        tabIndex={0}
        onClick={() => terminalInstances.current.get(currentSessionId)?.term.focus()}
        style={{ minHeight: '200px' }}
      />

      {/* Mobile & Android Virtual Keyboard Quick Bar & Direct Input Box */}
      <div className="border-t border-slate-800/80 bg-slate-900/95 flex flex-col shrink-0 select-none">
        {/* Input Text Form khusus Mobile Touch (Memastikan keyboard HP 100% muncul & bisa ngetik) */}
        <form onSubmit={handleMobileSubmit} className="p-1.5 flex items-center gap-1.5 border-b border-slate-800/60">
          <input
            type="text"
            value={mobileInputText}
            onChange={(e) => setMobileInputText(e.target.value)}
            placeholder="Ketik perintah / pesan disini..."
            className="flex-1 bg-slate-950 border border-slate-700/80 rounded-lg px-2.5 py-1 text-xs text-slate-100 placeholder-slate-500 font-mono focus:outline-none focus:border-amber-500 shadow-inner"
          />
          <button
            type="submit"
            className="px-3 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition-all shadow active:scale-95 flex items-center gap-1 shrink-0"
          >
            <span>Kirim</span>
            <span>↵</span>
          </button>
        </form>

        {/* Quick Functional Keys */}
        <div className="h-7 px-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar text-[10px] font-mono">
          <button
            type="button"
            onClick={() => {
              const inst = terminalInstances.current.get(currentSessionId);
              if (inst) {
                inst.term.focus();
                const ta = inst.element.querySelector('textarea');
                if (ta) ta.focus();
              }
            }}
            className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40 active:scale-95 shrink-0 font-sans font-bold"
          >
            ⌨️ Keyboard Layar
          </button>
          <div className="w-px h-3.5 bg-slate-700 mx-0.5 shrink-0" />
          <button
            type="button"
            onClick={() => sendKey('\x1b')}
            className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 active:scale-95 shrink-0"
          >
            Esc
          </button>
          <button
            type="button"
            onClick={() => sendKey('\t')}
            className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 active:scale-95 shrink-0"
          >
            Tab
          </button>
          <button
            type="button"
            onClick={() => sendKey('\x03')}
            className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-amber-400 font-bold active:scale-95 shrink-0"
          >
            Ctrl+C
          </button>
          <button
            type="button"
            onClick={() => sendKey('\x1b[A')}
            className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 active:scale-95 shrink-0"
            title="Panah Atas (Up Arrow)"
          >
            ↑
          </button>
          <button
            type="button"
            onClick={() => sendKey('\x1b[B')}
            className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 active:scale-95 shrink-0"
            title="Panah Bawah (Down Arrow)"
          >
            ↓
          </button>
          <button
            type="button"
            onClick={() => handleScrollAction('up')}
            className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-amber-300 font-semibold active:scale-95 shrink-0"
            title="Gulir ke Atas (Page Up)"
          >
            ▲ PgUp ⇞
          </button>
          <button
            type="button"
            onClick={() => handleScrollAction('down')}
            className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-amber-300 font-semibold active:scale-95 shrink-0"
            title="Gulir ke Bawah (Page Down)"
          >
            ▼ PgDn ⇟
          </button>
          <button
            type="button"
            onClick={() => handleScrollToEdge('top')}
            className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-slate-200 active:scale-95 shrink-0"
            title="Lompat ke Paling Atas (Home)"
          >
            ⤒ Top
          </button>
          <button
            type="button"
            onClick={() => handleScrollToEdge('bottom')}
            className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-slate-200 active:scale-95 shrink-0"
            title="Lompat ke Paling Bawah (End)"
          >
            ⤓ End
          </button>
        </div>
      </div>

      {/* Modal Delegasi Tugas Manual ke Worker 1..32 */}
      {isDelegateModalOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-6"
          onClick={(e) => {
            e.stopPropagation();
            setIsDelegateModalOpen(false);
          }}
        >
          <form
            onSubmit={handleManualDispatch}
            onClick={(e) => e.stopPropagation()}
            className="bg-[#0b101b] border border-slate-800 rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden flex flex-col"
          >
            <div className="px-4 py-3 border-b border-slate-800 bg-slate-900/90 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span>⚡</span>
                <h3 className="text-sm font-bold text-slate-100">Delegasikan Tugas ke Worker</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsDelegateModalOpen(false)}
                className="text-slate-400 hover:text-slate-200 p-1 rounded hover:bg-slate-800 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-4 space-y-3 text-xs">
              {dispatchError && (
                <div className="px-3 py-2 rounded-lg bg-rose-950/60 border border-rose-800 text-rose-300">
                  {dispatchError}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    Target Worker (1..32)
                  </label>
                  <select
                    value={delegateWorkerId}
                    onChange={(e) => setDelegateWorkerId(parseInt(e.target.value, 10))}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200 font-mono focus:outline-none focus:border-amber-500"
                  >
                    {Array.from({ length: maxWorkers }, (_, idx) => idx + 1).map((num) => (
                      <option key={num} value={num}>
                        Worker {num}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    Auto-Launch CLI (Opsional)
                  </label>
                  <select
                    value={delegateAgent}
                    onChange={(e) => setDelegateAgent(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200 font-mono focus:outline-none focus:border-amber-500"
                  >
                    <option value="agy">agy</option>
                    <option value="opencode">opencode</option>
                    <option value="commandcode">commandcode</option>
                    <option value="">Shell Biasa (Tanpa CLI)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  Instruksi &amp; SCOPE_FILES untuk Worker
                </label>
                <textarea
                  rows={5}
                  value={delegateTask}
                  onChange={(e) => setDelegateTask(e.target.value)}
                  placeholder="Contoh: SCOPE_FILES: src/components/Header.tsx. Perbaiki responsive padding navbar lalu jalankan npm run build."
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-slate-200 font-mono text-xs focus:outline-none focus:border-amber-500 resize-y"
                />
              </div>
            </div>

            <div className="px-4 py-3 border-t border-slate-800 bg-slate-900/70 flex items-center justify-end gap-2 text-xs">
              <button
                type="button"
                onClick={() => setIsDelegateModalOpen(false)}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isDispatching}
                className="px-4 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold cursor-pointer disabled:opacity-50"
              >
                {isDispatching ? 'Mengirim...' : `Kirim ke Worker ${delegateWorkerId}`}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Editor skript.md */}
      <div onClick={(e) => e.stopPropagation()}>
        <SkriptEditorModal
          isOpen={isSkriptModalOpen}
          onClose={() => setIsSkriptModalOpen(false)}
          projectPath={projectPath}
          projectName={projectName}
        />
      </div>
    </div>
  );
};
