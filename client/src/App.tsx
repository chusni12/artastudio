import { UniversalAgentTerminal } from './components/UniversalAgentTerminal';
import { PreviewOfflineOverlay } from './components/preview/PreviewOfflineOverlay';
import {
  fetchPreviewContext,
  probePreviewServer,
  buildStartServerPrompt,
  type PreviewContext,
  type PreviewServerState,
} from './services/previewContextService';
import { localDB } from './services/localDbService';
import { AddProjectModal } from './components/AddProjectModal';
import { StudioProjectHubModal, HubTabId } from './components/StudioProjectHubModal';
import { IndexedDbPersistenceTestModal } from './components/IndexedDbPersistenceTestModal';
import { AIProviderSettingsModal } from './components/AIProviderSettingsModal';
import { SecurityCheckModal } from './components/SecurityCheckModal';
import { CommitDiffModal } from './components/chat/CommitDiffModal';
import { CommitCard } from './components/chat/CommitCard';
import { ActionLogInspector } from './components/chat/ActionLogInspector';
import { UpdateNotificationToast, type UpdateInfo } from './components/UpdateNotificationToast';
import type { CommitItem } from './components/chat/types';
import type { SecurityAuditReport } from '../../shared/types';
import React, { useState, useEffect, useRef } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Folder,
  LayoutGrid,
  MessageSquare,
  Mic,
  MoreVertical,
  Pin,
  Play,
  Pause,
  Plus,
  Square,
  RotateCw,
  Search,
  Filter,
  Send,
  Settings,
  Sparkles,
  X,
  ExternalLink,
  GitCommit,
  GitBranch,
  FileCode,
  Monitor,
  Tablet,
  Smartphone,
  Maximize2,
  Minimize2,
  Minus,
  Save,
  RotateCcw,
  Layout,
  Check,
  ChevronDown,
  LogOut,
} from 'lucide-react';
import type {
  RepoProject,
  RepoBranch,
  CommitInfo,
  DetectedError,
  ChatMessage,
  ProcessStatus,
  WebSocketEvent,
  AIActionLog,
} from '../../shared/types';

export default function App() {
  // State: Server connection & Workspaces
  const [wsConnected, setWsConnected] = useState<boolean>(false);
  const [mobileView, setMobileView] = useState<'preview' | 'chat' | 'projects'>('preview');
  const [isMobileScreen, setIsMobileScreen] = useState<boolean>(
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );

  useEffect(() => {
    const handleResize = () => setIsMobileScreen(window.innerWidth < 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const [workspaces, setWorkspaces] = useState<RepoProject[]>([]);
  const [selectedRepo, setSelectedRepo] = useState<RepoProject | null>(null);
  const [selectedBranchPath, setSelectedBranchPath] = useState<string>('');

  // Mobile specific UI states
  const [searchProjectQuery, setSearchProjectQuery] = useState<string>('');
  const [showRunningOnly, setShowRunningOnly] = useState<boolean>(false);
  const [isMobileRouteOpen, setIsMobileRouteOpen] = useState<boolean>(false);
  const [selectedCommitDiff, setSelectedCommitDiff] = useState<CommitItem | null>(null);
  const [isCommitDiffOpen, setIsCommitDiffOpen] = useState<boolean>(false);

  const quickChips = [
    '✨ Desain ulang header',
    '⚡ Optimasi performa',
    '🎨 Ganti tema gelap',
    '🧪 Jalankan unit test',
    '📱 Sempurnakan tampilan mobile',
  ];

  // Derived: Current active branch and active workspace
  const activeBranch =
    selectedRepo?.branches.find((b) => b.path === selectedBranchPath) ||
    selectedRepo?.branches.find((b) => b.isCurrent) ||
    selectedRepo?.branches.find((b) => b.name === 'main') ||
    selectedRepo?.branches.find((b) => b.name === 'master') ||
    selectedRepo?.branches.find((b) => b.name === 'bowhead') ||
    selectedRepo?.branches[0];

  const activePath = activeBranch?.path || selectedRepo?.defaultPath || '';

  const selectedWorkspace = selectedRepo
    ? {
        id: selectedRepo.id,
        name: selectedRepo.name,
        repoUrl: selectedRepo.repoUrl,
        path: activePath,
        framework: selectedRepo.framework,
        branch: activeBranch?.name || '',
        activeBranch,
      }
    : null;

  // State: Git & Process
  const [commits, setCommits] = useState<CommitInfo[]>([]);
  const [devStatus, setDevStatus] = useState<ProcessStatus | null>(null);
  const [isStartingDev, setIsStartingDev] = useState<boolean>(false);

  // State: Chat & Sensor
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const latestAssistantMsgId = messages.filter((m) => m.sender === 'assistant').slice(-1)[0]?.id;
  const [inputPrompt, setInputPrompt] = useState<string>('');
  const [isSendingPrompt, setIsSendingPrompt] = useState<boolean>(false);
  const [activeErrors, setActiveErrors] = useState<DetectedError[]>([]);
  const [isAutoFixing, setIsAutoFixing] = useState<boolean>(false);

  // State: Preview Viewport
  const [viewportMode, setViewportMode] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [previewUrl, setPreviewUrl] = useState<string>('http://localhost:5173');
  // Konteks preview dinamis (port privat, perintah start, status server proyek)
  const [previewContext, setPreviewContext] = useState<PreviewContext | null>(null);
  const [previewServerState, setPreviewServerState] = useState<PreviewServerState>('checking');
  const [manualPortInput, setManualPortInput] = useState<string>('');
  const [isPreviewPaused, setIsPreviewPaused] = useState<boolean>(false);
  const [isStoppingDev, setIsStoppingDev] = useState<boolean>(false);

  /** Cek apakah port preview di-override secara manual oleh user */
  const hasManualPortOverride = (targetPath?: string) => {
    const p = targetPath || selectedBranchPath || selectedRepo?.defaultPath || '';
    if (!p || typeof window === 'undefined') return false;
    try {
      return Boolean(localStorage.getItem(`artastudio_preview_port_${p}`));
    } catch {
      return false;
    }
  };

  /** Hentikan dev server yang sedang berjalan */
  const handleStopDevServer = async () => {
    const targetPath = selectedBranchPath || selectedRepo?.defaultPath || '';
    if (!targetPath) return;
    setIsStoppingDev(true);
    try {
      const res = await fetch('/api/process/stop', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectPath: targetPath }),
      });
      const data = await res.json();
      if (data.success) {
        setDevStatus(null);
        setPreviewServerState('offline');
      }
    } catch (err) {
      console.error('Gagal menghentikan dev server:', err);
    } finally {
      setIsStoppingDev(false);
    }
  };
  const [showLogs, setShowLogs] = useState<boolean>(false);
  const [logs, setLogs] = useState<string[]>([]);
  const [isDeploying, setIsDeploying] = useState<boolean>(false);
  const [isProjectHubOpen, setIsProjectHubOpen] = useState<boolean>(false);
  const [isIndexedDbTestOpen, setIsIndexedDbTestOpen] = useState<boolean>(false);
  const [projectHubInitialTab, setProjectHubInitialTab] = useState<HubTabId>('domains');
  const [isAddProjectOpen, setIsAddProjectOpen] = useState<boolean>(false);
  const [selectedRoutePath, setSelectedRoutePath] = useState<string>('/');
  const [isRouteDropdownOpen, setIsRouteDropdownOpen] = useState<boolean>(false);
  const projectRoutesMap: Record<string, { label: string; path: string }[]> = {
    artaloka: [
      { label: 'Halaman Utama', path: '/' },
      { label: 'Katalog Marketplace', path: '/marketplace' },
      { label: 'Komisi Custom', path: '/commissions' },
      { label: 'Ruang Seniman', path: '/ruang-seniman' },
      { label: 'Pameran Seni (Galeri)', path: '/pameran-galeri' },
      { label: 'Toko Arta & Reward', path: '/toko' },
      { label: 'Profil Saya', path: '/profile' },
      { label: 'Item Saya', path: '/item-saya' },
      { label: 'Studio Paint (Draw)', path: '/studiopaint' },
      { label: 'Bantuan & FAQ', path: '/pusat-bantuan' },
      { label: 'Admin Dashboard', path: '/admin' },
    ],
    tahqiq: [
      { label: 'Beranda Tahqiq', path: '/' },
      { label: 'Katalog Kitab & Naskah', path: '/katalog' },
      { label: 'Editor Tahqiq', path: '/editor' },
      { label: 'Bantuan & Panduan', path: '/bantuan' },
    ],
    artastudio: [
      { label: 'Studio Dashboard', path: '/' },
      { label: 'Status & Logs API', path: '/api/health' },
      { label: 'Daftar Workspace', path: '/api/workspaces' },
    ],
  };

  const getActiveProjectRoutes = () => {
    const id = (selectedRepo?.name || selectedRepo?.id || '').toLowerCase();
    if (id.includes('artaloka')) return projectRoutesMap.artaloka;
    if (id.includes('tahqiq')) return projectRoutesMap.tahqiq;
    if (id.includes('studio')) return projectRoutesMap.artastudio;
    return [
      { label: 'Halaman Utama', path: '/' },
      { label: 'Tentang Kami', path: '/about' },
      { label: 'Kontak', path: '/contact' },
    ];
  };

  const currentProjectRoutes = getActiveProjectRoutes();
  const [isAISettingsOpen, setIsAISettingsOpen] = useState<boolean>(false);
  const [isSecurityModalOpen, setIsSecurityModalOpen] = useState<boolean>(false);
  const [securityReport, setSecurityReport] = useState<SecurityAuditReport | null>(null);
  const [isLoadingSecurity, setIsLoadingSecurity] = useState<boolean>(false);
  const [isSidebarPinned, setIsSidebarPinned] = useState<boolean>(true);
  const [isSidebarHovered, setIsSidebarHovered] = useState<boolean>(false);
  const [deployNotification, setDeployNotification] = useState<string | null>(null);
  const [gitToast, setGitToast] = useState<{
    id: string;
    message: string;
    shortHash: string;
    author?: string;
    commit?: CommitItem;
  } | null>(null);
  const [appUpdateInfo, setAppUpdateInfo] = useState<UpdateInfo | null>(null);
  const [dismissedUpdateHash, setDismissedUpdateHash] = useState<string | null>(null);

  // Auto-dismiss git toast after 7s
  useEffect(() => {
    if (gitToast) {
      const timer = setTimeout(() => {
        setGitToast(null);
      }, 7000);
      return () => clearTimeout(timer);
    }
  }, [gitToast]);

  // Periodic In-App Auto-Updater Poller (check-update)
  useEffect(() => {
    let cancelled = false;

    const checkSystemUpdate = async () => {
      try {
        const res = await fetch('/api/system/check-update');
        if (!res.ok) return;
        const data: UpdateInfo = await res.json();
        if (cancelled) return;
        if (data?.hasUpdate) {
          setAppUpdateInfo(data);
        } else {
          setAppUpdateInfo(null);
        }
      } catch {
        // Ignore network errors during background update check
      }
    };

    const initialTimer = setTimeout(checkSystemUpdate, 1500);
    const intervalId = setInterval(checkSystemUpdate, 45000);

    return () => {
      cancelled = true;
      clearTimeout(initialTimer);
      clearInterval(intervalId);
    };
  }, []);

  // Sync active project path to backend Git Watcher
  useEffect(() => {
    if (activePath) {
      fetch('/api/git/active-project', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectPath: activePath }),
      }).catch(() => {});
    }
  }, [activePath]);

  // Layout & Resizing States (Desktop)
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(true);
  const [isChatOpen, setIsChatOpen] = useState<boolean>(true);
  const [chatWidthPercent, setChatWidthPercent] = useState<number>(30);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [middlePanelMode, setMiddlePanelMode] = useState<'terminal' | 'chat'>('terminal');

  // Window Layout & Fullscreen Management State
  const [isWindowMenuOpen, setIsWindowMenuOpen] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [windowToast, setWindowToast] = useState<string | null>(null);
  const windowMenuRef = useRef<HTMLDivElement>(null);

  // Detect whether running inside Electron / Linux AppImage
  const isDesktopApp = Boolean(
    typeof window !== 'undefined' && (window as any).artastudioDesktop?.isElectron
  );

  // Monitor fullscreen changes (Both HTML5 DOM and Native Desktop AppImage / Electron)
  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFsChange);

    const desktop = (window as any).artastudioDesktop;
    let unsubFs = () => {};
    if (desktop) {
      if (typeof desktop.getWindowState === 'function') {
        desktop.getWindowState().then((state: any) => {
          if (state?.isFullScreen) setIsFullscreen(true);
        }).catch(() => {});
      }
      if (typeof desktop.onFullScreenChange === 'function') {
        unsubFs = desktop.onFullScreenChange((isFs: boolean) => {
          setIsFullscreen(Boolean(isFs));
        });
      }
    }

    // Global keyboard trap for Escape and F11 to unlock window from full mode
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (desktop && typeof desktop.exitFullscreen === 'function') {
          desktop.exitFullscreen();
        }
        if (document.fullscreenElement) {
          document.exitFullscreen().catch(() => {});
        }
      } else if (e.key === 'F11') {
        if (desktop && typeof desktop.toggleFullscreen === 'function') {
          e.preventDefault();
          desktop.toggleFullscreen();
        }
      }
    };
    window.addEventListener('keydown', handleGlobalKeyDown);

    return () => {
      document.removeEventListener('fullscreenchange', handleFsChange);
      window.removeEventListener('keydown', handleGlobalKeyDown);
      unsubFs();
    };
  }, []);

  // Close window menu when clicked outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (windowMenuRef.current && !windowMenuRef.current.contains(e.target as Node)) {
        setIsWindowMenuOpen(false);
      }
    };
    if (isWindowMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [isWindowMenuOpen]);

  // Load saved layout on initial render
  useEffect(() => {
    try {
      const raw = localStorage.getItem('artastudio_saved_window_layout');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (typeof parsed.isSidebarOpen === 'boolean') setIsSidebarOpen(parsed.isSidebarOpen);
        if (typeof parsed.isChatOpen === 'boolean') setIsChatOpen(parsed.isChatOpen);
        if (typeof parsed.chatWidthPercent === 'number' && parsed.chatWidthPercent >= 15 && parsed.chatWidthPercent <= 85) {
          setChatWidthPercent(parsed.chatWidthPercent);
        }
      }
    } catch (_) {}
  }, []);

  // Save current window layout
  const handleSaveWindowLayout = () => {
    try {
      localStorage.setItem(
        'artastudio_saved_window_layout',
        JSON.stringify({
          isSidebarOpen,
          isChatOpen,
          chatWidthPercent,
        })
      );
      setWindowToast('Tata letak jendela berhasil disimpan!');
      setTimeout(() => setWindowToast(null), 3000);
      setIsWindowMenuOpen(false);
    } catch (_) {}
  };

  // Restore saved layout
  const handleRestoreSavedLayout = () => {
    try {
      const raw = localStorage.getItem('artastudio_saved_window_layout');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (typeof parsed.isSidebarOpen === 'boolean') setIsSidebarOpen(parsed.isSidebarOpen);
        if (typeof parsed.isChatOpen === 'boolean') setIsChatOpen(parsed.isChatOpen);
        if (typeof parsed.chatWidthPercent === 'number') setChatWidthPercent(parsed.chatWidthPercent);
        setWindowToast('Tata letak jendela dipulihkan!');
        setTimeout(() => setWindowToast(null), 2500);
      } else {
        setWindowToast('Belum ada tata letak yang disimpan.');
        setTimeout(() => setWindowToast(null), 2500);
      }
      setIsWindowMenuOpen(false);
    } catch (_) {}
  };

  // Reset layout to default (and exit fullscreen from AppImage & DOM)
  const handleResetLayout = () => {
    // 1. Electron Preload IPC (if available)
    const desktop = (window as any).artastudioDesktop;
    if (desktop) {
      if (typeof desktop.restoreNormalWindow === 'function') {
        desktop.restoreNormalWindow();
      } else if (typeof desktop.exitFullscreen === 'function') {
        desktop.exitFullscreen();
      }
    }

    // 2. HTML5 Fullscreen Exit
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }

    // 3. Native Linux Window Manager Backend Trigger (wmctrl / OS level)
    fetch('/api/system/window-manager', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'restore' }),
    }).catch(() => {});

    setIsSidebarOpen(true);
    setIsChatOpen(true);
    setChatWidthPercent(45);
    setIsFullscreen(false);
    setWindowToast(
      isDesktopApp
        ? 'Ukuran AppImage dikembalikan ke jendela normal (1440x900) & Split 45:55!'
        : 'Ukuran jendela dikembalikan ke standar (Split 45:55)!'
    );
    setTimeout(() => setWindowToast(null), 2500);
    setIsWindowMenuOpen(false);
  };

  // Toggle fullscreen (AppImage / Electron window or Web browser)
  const handleToggleFullscreen = () => {
    const desktop = (window as any).artastudioDesktop;
    if (desktop && typeof desktop.toggleFullscreen === 'function') {
      desktop.toggleFullscreen();
    } else {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(() => {});
      } else {
        document.exitFullscreen().catch(() => {});
      }
    }

    // Trigger backend OS window toggle as well
    fetch('/api/system/window-manager', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'fullscreen' }),
    }).catch(() => {});

    setIsFullscreen((prev) => !prev);
    setIsWindowMenuOpen(false);
  };

  // Minimize Desktop AppImage to taskbar
  const handleDesktopMinimize = () => {
    const desktop = (window as any).artastudioDesktop;
    if (desktop && typeof desktop.minimize === 'function') {
      desktop.minimize();
    }

    // Trigger backend OS minimize as fallback
    fetch('/api/system/window-manager', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'minimize' }),
    }).catch(() => {});

    setIsWindowMenuOpen(false);
  };

  // Close Desktop AppImage
  const handleDesktopClose = () => {
    const desktop = (window as any).artastudioDesktop;
    if (desktop && typeof desktop.close === 'function') {
      desktop.close();
    }
    setIsWindowMenuOpen(false);
  };

  const wsRef = useRef<WebSocket | null>(null);
  const chatScrollRef = useRef<HTMLDivElement>(null);

  // Initial Data Fetch
  useEffect(() => {
    fetchWorkspaces();
    fetchChatHistory();
    fetchErrors();
    fetchDevStatus();
  }, []);

  // Setup WebSocket Client
  useEffect(() => {
    const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${wsProtocol}//${window.location.hostname}:4000`;

    let socket: WebSocket;
    let reconnectTimeout: ReturnType<typeof setTimeout>;

    function connect() {
      try {
        socket = new WebSocket(wsUrl);
        wsRef.current = socket;

        socket.onopen = () => {
          setWsConnected(true);
          setLogs((prev) => [...prev, `[WebSocket] Terhubung ke ArtaStudio Core Server di ${wsUrl}`]);
        };

        socket.onclose = () => {
          setWsConnected(false);
          setLogs((prev) => [...prev, `[WebSocket] Terputus. Mencoba menghubungkan kembali...`]);
          reconnectTimeout = setTimeout(connect, 3000);
        };

        socket.onerror = () => {
          setWsConnected(false);
        };

        socket.onmessage = (event) => {
          try {
            const data: WebSocketEvent = JSON.parse(event.data);
            handleWebSocketMessage(data);
          } catch {
            // Ignore non-json
          }
        };
      } catch (err) {
        setWsConnected(false);
        reconnectTimeout = setTimeout(connect, 3000);
      }
    }

    connect();

    return () => {
      clearTimeout(reconnectTimeout);
      if (socket) socket.close();
    };
  }, []);

  // Handle incoming WebSocket messages
  const handleWebSocketMessage = (payload: WebSocketEvent) => {
    const channel = payload.channel as string;
    if (channel === 'logs') {
      if (payload.event === 'process:stdout' || payload.event === 'process:stderr') {
        const text = (payload.data as any)?.text || '';
        setLogs((prev) => [...prev.slice(-300), text.trim()]);
      } else if (payload.event === 'log:new' && payload.data) {
        const msg = (payload.data as any).message;
        if (msg) setLogs((prev) => [...prev.slice(-300), msg]);
      }
    } else if (channel === 'errors') {
      if (payload.event === 'error:detected') {
        setActiveErrors((prev) => [payload.data as DetectedError, ...prev]);
      }
    } else if (channel === 'chat') {
      if (payload.event === 'message:new' || payload.event === 'message:update') {
        const msg = payload.data as ChatMessage;
        setMessages((prev) => {
          if (prev.some((m) => m.id === msg.id)) {
            return prev.map((m) => (m.id === msg.id ? { ...m, ...msg } : m));
          }
          return [...prev, msg];
        });
      } else if (payload.event === 'message:chunk' || payload.event === 'text_delta') {
        const chunkData = payload.data as any;
        const targetId = chunkData.id || chunkData.message?.id;
        const newText = chunkData.accumulated ?? chunkData.text ?? chunkData.message?.text;
        const newStatus = chunkData.status || chunkData.message?.status;
        const newActionLogs = chunkData.actionLogs || chunkData.message?.actionLogs;
        if (targetId) {
          setMessages((prev) => {
            const updated = prev.map((m) =>
              m.id === targetId
                ? {
                    ...m,
                    text: newText !== undefined ? newText : (m.text + (chunkData.delta || '')),
                    status: newStatus || m.status,
                    actionLogs: newActionLogs || m.actionLogs,
                  }
                : m
            );
            const activeSess =
              (selectedRepo ? `ws_${selectedRepo.id.replace(/[^a-zA-Z0-9_-]/g, '_')}` : null) ||
              (typeof window !== 'undefined' ? localStorage.getItem('artastudio_active_session_id') : null) ||
              'default';
            localDB.saveChatSession(activeSess, selectedRepo?.id || 'default', updated).catch(() => {});
            return updated;
          });
        }
      } else if (payload.event === 'message:status' || payload.event === 'status') {
        const statusData = payload.data as any;
        const targetId = statusData.id || statusData.message?.id;
        const newStatus = statusData.status;
        const statusMsg = statusData.statusMessage || statusData.message;
        const newActionLogs = statusData.actionLogs || statusData.message?.actionLogs;
        if (targetId) {
          setMessages((prev) => {
            const updated = prev.map((m) =>
              m.id === targetId
                ? {
                    ...m,
                    status: newStatus,
                    statusMessage: typeof statusMsg === 'string' ? statusMsg : (m as any).statusMessage,
                    text: statusData.text !== undefined ? statusData.text : m.text,
                    actionLogs: newActionLogs || m.actionLogs,
                  }
                : m
            );
            const activeSess =
              (selectedRepo ? `ws_${selectedRepo.id.replace(/[^a-zA-Z0-9_-]/g, '_')}` : null) ||
              (typeof window !== 'undefined' ? localStorage.getItem('artastudio_active_session_id') : null) ||
              'default';
            localDB.saveChatSession(activeSess, selectedRepo?.id || 'default', updated).catch(() => {});
            return updated;
          });
        }
      } else if (payload.event === 'message:action_log' || payload.event === 'action_log') {
        const logData = payload.data as any;
        const targetId = logData.id || logData.messageId || logData.message?.id;
        const newLog = logData.actionLog as AIActionLog | undefined;
        const allLogs = logData.actionLogs as AIActionLog[] | undefined;
        if (targetId) {
          setMessages((prev) => {
            const updated = prev.map((m) => {
              if (m.id !== targetId) return m;
              let updatedLogs = allLogs ? [...allLogs] : [...(m.actionLogs || [])];
              if (!allLogs && newLog) {
                const idx = updatedLogs.findIndex((l) => l.id === newLog.id);
                if (idx >= 0) {
                  updatedLogs[idx] = newLog;
                } else {
                  updatedLogs.push(newLog);
                }
              }
              return {
                ...m,
                actionLogs: updatedLogs,
              };
            });
            const activeSess =
              (selectedRepo ? `ws_${selectedRepo.id.replace(/[^a-zA-Z0-9_-]/g, '_')}` : null) ||
              (typeof window !== 'undefined' ? localStorage.getItem('artastudio_active_session_id') : null) ||
              'default';
            localDB.saveChatSession(activeSess, selectedRepo?.id || 'default', updated).catch(() => {});
            return updated;
          });
        }
      }
    } else if (channel === 'process') {
      if (payload.event === 'status_change') {
        const procData = payload.data as any;
        const currentPath = selectedBranchPath || selectedRepo?.defaultPath;
        if (procData && procData.projectPath === currentPath) {
          setDevStatus(procData);
          if (!hasManualPortOverride(currentPath) && procData.status === 'running') {
            if (procData.port) {
              setManualPortInput(String(procData.port));
            }
            if (procData.url) {
              setPreviewUrl(procData.url);
            }
          }
        }
      }
    } else if (channel === 'system') {
      if (payload.event === 'deploy:started') {
        setIsDeploying(true);
        setDeployNotification('Edge deployment sedang berlangsung...');
      } else if (payload.event === 'deploy:finished') {
        setIsDeploying(false);
        setDeployNotification(`Edge deployment sukses: ${(payload.data as any)?.url || ''}`);
        setTimeout(() => setDeployNotification(null), 6000);
      } else if (payload.event === 'update:available') {
        const updateData = payload.data as UpdateInfo;
        if (updateData?.hasUpdate) {
          setAppUpdateInfo(updateData);
        }
      } else if (payload.event === 'update:progress') {
        window.dispatchEvent(new CustomEvent('artastudio:system:update_progress', { detail: payload.data }));
      }
    } else if (channel === 'workspaces') {
      if (payload.event === 'clone:progress') {
        const data = payload.data as any;
        if (data?.text) {
          setLogs((prev) => [...prev.slice(-300), `[Git Clone] ${data.text}`]);
        }
        window.dispatchEvent(new CustomEvent('artastudio:clone:progress', { detail: data }));
      }
    } else if (channel === 'git') {
      if (payload.event === 'commit:new') {
        const { commit, projectPath } = (payload.data as any) || {};
        if (commit) {
          const commitItem: CommitItem = {
            id: commit.hash || commit.id,
            hash: commit.hash,
            shortHash: commit.shortHash || commit.hash?.slice(0, 7) || '',
            message: commit.message || 'Update commit baru',
            author: commit.author || 'Developer',
            timestamp:
              typeof commit.timestamp === 'string' && commit.timestamp.includes(':')
                ? commit.timestamp
                : new Date(commit.date || Date.now()).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  }),
            branch: commit.branch || activeBranch?.name || 'main',
            filesChanged: commit.filesChanged ?? 1,
            additions: commit.additions ?? 0,
            deletions: commit.deletions ?? 0,
            isGitHubSync: true,
            source: 'github',
          };

          const commitMsg: ChatMessage = {
            id: `commit_${commit.hash || commit.shortHash || Date.now()}`,
            sender: 'system',
            text: commit.message || 'Update commit baru',
            timestamp: commit.date || commit.timestamp || new Date().toISOString(),
            type: 'commit' as any,
            commitHash: commit.hash,
            commit: commitItem,
          };

          // Masukkan kartu commit ke feed messages chat aktif
          setMessages((prev) => {
            if (prev.some((m) => m.commitHash === commit.hash || m.id === commitMsg.id)) {
              return prev;
            }
            return [...prev, commitMsg];
          });

          // Perbarui list commits lokal agar sinkron
          setCommits((prev) => {
            if (prev.some((c) => c.hash === commit.hash)) return prev;
            return [
              {
                hash: commit.hash,
                shortHash: commit.shortHash || commit.hash.slice(0, 7),
                message: commit.message,
                author: commit.author || 'Developer',
                date: commit.date || new Date().toISOString(),
                type: commit.type || 'other',
              },
              ...prev,
            ];
          });

          // Tampilkan toast notifikasi di pojok kiri bawah
          setGitToast({
            id: commit.hash || String(Date.now()),
            message: commit.message || 'Update commit baru',
            shortHash: commit.shortHash || commit.hash?.slice(0, 7) || '',
            author: commit.author || 'Developer',
            commit: commitItem,
          });
        }
      }
    }
  };

  // Auto-sync chat messages to IndexedDB
  useEffect(() => {
    if (messages.length > 0) {
      const sessId =
        (selectedRepo ? `ws_${selectedRepo.id.replace(/[^a-zA-Z0-9_-]/g, '_')}` : null) ||
        (typeof window !== 'undefined' ? localStorage.getItem('artastudio_active_session_id') : null) ||
        'default';
      const pId = selectedRepo?.id || 'default';
      localDB.saveChatSession(sessId, pId, messages).catch(() => {});
    }
  }, [messages, selectedRepo]);

  // Scroll chat to bottom on new messages
  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [messages]);

  // Fetch API handlers
  const fetchWorkspaces = async () => {
    try {
      const res = await fetch('/api/workspaces');
      const data = await res.json();
      if (data.success && (data.workspaces || data.repos)) {
        const repoList: RepoProject[] = data.workspaces || data.repos;
                setWorkspaces(repoList);
        // Persist to IndexedDB
        repoList.forEach((r) => {
          localDB.saveWorkspace({
            id: r.id,
            name: r.name,
            repoUrl: r.repoUrl,
            defaultPath: r.defaultPath,
            framework: r.framework,
            pinned: true,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          }).catch(() => {});
        });
        if (repoList.length > 0 && !selectedRepo) {
          const lastRepoId = typeof window !== 'undefined' ? localStorage.getItem('artastudio_last_repo_id') : null;
          const currentRepo =
            (lastRepoId && repoList.find((r) => r.id === lastRepoId)) ||
            repoList.find((r) => r.branches.some((b) => b.isCurrent)) ||
            repoList[0];
          const currentBranch =
            currentRepo.branches.find((b) => b.isCurrent) ||
            currentRepo.branches.find((b) => b.name === 'main') ||
            currentRepo.branches.find((b) => b.name === 'master') ||
            currentRepo.branches.find((b) => b.name === 'bowhead') ||
            currentRepo.branches[0];
          setSelectedRepo(currentRepo);
          const initialPath = currentBranch?.path || currentRepo.defaultPath;
          setSelectedBranchPath(initialPath);
          fetchCommits(initialPath);
          updatePreviewUrl(currentRepo, initialPath);
          const projectSessionId = `ws_${currentRepo.id.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
          fetchChatHistory(projectSessionId);
        }
      }
    } catch (err) {
      console.error('Gagal mengambil daftar workspaces:', err);
    }
  };

  /** Muat konteks preview (port privat, URL, perintah start) dari package.json & config proyek. */
  const loadPreviewContext = async (targetPath: string): Promise<PreviewContext | null> => {
    if (!targetPath) return null;
    const manualOverride = localStorage.getItem(`artastudio_preview_port_${targetPath}`);
    const ctx = await fetchPreviewContext(targetPath);

    if (manualOverride) {
      const trimmed = manualOverride.trim();
      let targetUrl = trimmed;
      let portNum = ctx?.port || 8080;
      if (/^\d+$/.test(trimmed)) {
        portNum = parseInt(trimmed, 10);
        targetUrl = `http://localhost:${portNum}`;
      } else if (!/^https?:\/\//i.test(trimmed)) {
        targetUrl = `http://${trimmed}`;
        const m = targetUrl.match(/:(\d+)/);
        if (m) portNum = parseInt(m[1], 10);
      } else {
        const m = targetUrl.match(/:(\d+)/);
        if (m) portNum = parseInt(m[1], 10);
      }
      const overriddenCtx: PreviewContext = ctx
        ? { ...ctx, port: portNum, url: targetUrl }
        : {
            projectPath: targetPath,
            framework: 'custom',
            port: portNum,
            url: targetUrl,
            startCommand: 'npm run dev',
            source: 'manual',
          };
      setPreviewContext(overriddenCtx);
      setPreviewUrl(targetUrl);
      setManualPortInput(String(portNum));
      return overriddenCtx;
    }

    if (ctx) {
      setPreviewContext(ctx);
      const isRunningCurrent = devStatus && devStatus.projectPath === targetPath && devStatus.status === 'running';
      const effectivePort = isRunningCurrent && devStatus.port ? devStatus.port : ctx.port;
      const effectiveUrl = isRunningCurrent && devStatus.url ? devStatus.url : ctx.url;

      if (effectiveUrl) {
        setPreviewUrl(effectiveUrl);
      }
      if (effectivePort) {
        setManualPortInput(String(effectivePort));
      }
    }
    return ctx;
  };

  /** Terapkan input manual port atau URL dari header preview bar */
  const applyManualPortOrUrl = (rawInput: string) => {
    const trimmed = rawInput.trim();
    if (!trimmed) return;

    setIsPreviewPaused(false);

    let targetUrl = trimmed;
    let targetPort = '';

    if (/^\d+$/.test(trimmed)) {
      targetPort = trimmed;
      targetUrl = `http://localhost:${trimmed}`;
    } else if (!/^https?:\/\//i.test(trimmed)) {
      targetUrl = `http://${trimmed}`;
      const m = targetUrl.match(/:(\d+)/);
      if (m) targetPort = m[1];
    } else {
      const m = targetUrl.match(/:(\d+)/);
      if (m) targetPort = m[1];
    }

    // Pertahankan rute halaman aktif jika relevan
    try {
      const parsed = new URL(targetUrl);
      if (selectedRoutePath && selectedRoutePath !== '/' && parsed.pathname === '/') {
        parsed.pathname = selectedRoutePath;
        targetUrl = parsed.toString();
      }
    } catch {}

    const targetPath = selectedBranchPath || selectedRepo?.defaultPath || '';
    if (targetPath) {
      try {
        localStorage.setItem(`artastudio_preview_port_${targetPath}`, targetPort || targetUrl);
      } catch {}
    }

    setPreviewUrl(targetUrl);
    setManualPortInput(targetPort || trimmed);

    setPreviewContext((prev) => {
      const pNum = targetPort ? parseInt(targetPort, 10) : (prev?.port || 8080);
      if (prev) {
        return { ...prev, port: pNum, url: targetUrl };
      }
      return {
        projectPath: targetPath,
        framework: 'custom',
        port: pNum,
        url: targetUrl,
        startCommand: 'npm run dev',
        source: 'manual',
      };
    });

    const iframe = document.getElementById('preview-iframe') as HTMLIFrameElement;
    if (iframe) iframe.src = targetUrl;
    const mobileIframe = document.getElementById('preview-iframe-mobile') as HTMLIFrameElement;
    if (mobileIframe) mobileIframe.src = targetUrl;

    setPreviewServerState('checking');
  };

  /** Reset port manual kembali ke deteksi otomatis */
  const resetToAutoPort = () => {
    const targetPath = selectedBranchPath || selectedRepo?.defaultPath || '';
    if (targetPath) {
      try {
        localStorage.removeItem(`artastudio_preview_port_${targetPath}`);
      } catch {}
    }
    setPreviewServerState('checking');
    loadPreviewContext(targetPath).catch(() => {});
  };

  const updatePreviewUrl = (repo: RepoProject, targetPath: string) => {
    if (devStatus && devStatus.projectPath === targetPath && devStatus.url && devStatus.status === 'running') {
      if (!hasManualPortOverride(targetPath)) {
        setPreviewUrl(devStatus.url);
        if (devStatus.port) setManualPortInput(String(devStatus.port));
      }
    }
    // Port & perintah start tidak lagi di-hardcode: dibaca dinamis per proyek.
    setPreviewContext(null);
    setPreviewServerState('checking');
    loadPreviewContext(targetPath).catch(() => {});
  };

  // Sinkronisasi otomatis manualPortInput & previewUrl jika devStatus diperbarui (tanpa override manual)
  useEffect(() => {
    const currentPath = selectedBranchPath || selectedRepo?.defaultPath || '';
    if (!currentPath || !devStatus || devStatus.status !== 'running') return;
    if (devStatus.projectPath && devStatus.projectPath !== currentPath) return;

    if (!hasManualPortOverride(currentPath)) {
      if (devStatus.port) {
        setManualPortInput(String(devStatus.port));
      }
      if (devStatus.url && previewUrl !== devStatus.url) {
        setPreviewUrl(devStatus.url);
      }
    }
  }, [devStatus, selectedBranchPath, selectedRepo]);

  // Probe berulang ke URL preview milik proyek aktif (baru setelah konteks
  // proyek termuat, agar tidak ada kedipan false "offline" dari URL bawaan).
  // Nonaktif ketika preview dijeda/dimatikan untuk menghemat beban RAM & CPU.
  const probeTarget = previewContext?.url || null;
  useEffect(() => {
    if (!probeTarget || isPreviewPaused) {
      if (isPreviewPaused) {
        setPreviewServerState('offline');
      } else {
        setPreviewServerState('checking');
      }
      return;
    }
    let cancelled = false;
    let timer: number | undefined;

    const run = async () => {
      const ok = await probePreviewServer(probeTarget);
      if (cancelled) return;
      setPreviewServerState(ok ? 'online' : 'offline');
      timer = window.setTimeout(run, ok ? 5000 : 3000);
    };

    setPreviewServerState('checking');
    run();

    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
    };
  }, [probeTarget, isPreviewPaused]);

  /**
   * Tombol "Nyalakan server di sini": melempar prompt otomatis ke terminal AI
   * berisi lokasi proyek, port privat, URL preview, dan perintah start server.
   */
  const handleStartServerFromPreview = () => {
    const ctx = previewContext;
    if (!ctx) return;
    const promptText = buildStartServerPrompt(ctx);

    // Pastikan panel terminal ter-mount sebelum event input dikirim
    if (isMobileScreen) setMobileView('chat');
    else setIsChatOpen(true);
    window.setTimeout(() => {
      window.dispatchEvent(
        new CustomEvent('artastudio:terminal:input', { detail: { text: promptText } })
      );
    }, 500);

    setPreviewServerState('checking');
  };

  /** Probe ulang + muat ulang konteks preview proyek aktif. */
  const handleRetryPreview = () => {
    setPreviewServerState('checking');
    const targetPath = selectedBranchPath || selectedRepo?.defaultPath || '';
    loadPreviewContext(targetPath).catch(() => {});
  };

  const fetchCommits = async (projectPath: string) => {
    try {
      const res = await fetch(`/api/git/history?path=${encodeURIComponent(projectPath)}&limit=10`);
      const data = await res.json();
      if (data.success && data.commits) {
        setCommits(data.commits);
      }
    } catch (err) {
      console.error('Gagal mengambil git history:', err);
    }
  };

  const fetchChatHistory = async (targetSessionId?: string) => {
    const lastActiveSessionId =
      typeof window !== 'undefined' ? localStorage.getItem('artastudio_active_session_id') : null;
    const lastRepoId =
      typeof window !== 'undefined' ? localStorage.getItem('artastudio_last_repo_id') : null;
    const sessId =
      targetSessionId ||
      (selectedRepo ? `ws_${selectedRepo.id.replace(/[^a-zA-Z0-9_-]/g, '_')}` : null) ||
      lastActiveSessionId ||
      (lastRepoId ? `ws_${lastRepoId.replace(/[^a-zA-Z0-9_-]/g, '_')}` : 'default');

    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('artastudio_active_session_id', sessId);
      } catch {}
    }

    // 1. Instant Local Restore from IndexedDB browser
    try {
      const savedSession = await localDB.getChatSession(sessId);
      if (savedSession && Array.isArray(savedSession.messages) && savedSession.messages.length > 0) {
        setMessages(savedSession.messages);
      }
    } catch (dbErr) {
      console.warn('Gagal membaca cache lokal dari IndexedDB:', dbErr);
    }

    // 2. Background Sync from server
    try {
      const res = await fetch(`/api/chat/history?sessionId=${encodeURIComponent(sessId)}`);
      const data = await res.json();
      if (data.success && Array.isArray(data.messages)) {
        setMessages((prevMessages) => {
          // If server only has default welcome message, but local has conversation, keep local and sync to server
          const isServerOnlyWelcome =
            data.messages.length === 1 && data.messages[0].id === 'welcome';
          if (isServerOnlyWelcome && prevMessages.length > 1) {
            fetch('/api/chat/sync', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ sessionId: sessId, messages: prevMessages }),
            }).catch(() => {});
            return prevMessages;
          }

          // Merge server messages with local messages
          const merged = [...prevMessages];
          for (const sMsg of data.messages) {
            const idx = merged.findIndex((m) => m.id === sMsg.id);
            if (idx >= 0) {
              merged[idx] = { ...merged[idx], ...sMsg };
            } else {
              merged.push(sMsg);
            }
          }

          // Persist merged messages back to IndexedDB
          const pId = selectedRepo?.id || (lastRepoId || 'default');
          localDB.saveChatSession(sessId, pId, merged).catch(() => {});
          return merged;
        });
      }
    } catch (err) {
      console.error('Gagal mengambil riwayat chat dari server:', err);
    }
  };

  const fetchErrors = async () => {
    try {
      const res = await fetch('/api/sensor/errors');
      const data = await res.json();
      if (data.success && data.errors) {
        setActiveErrors(data.errors);
      }
    } catch (err) {
      console.error('Gagal mengambil error sensor:', err);
    }
  };

  const fetchDevStatus = async () => {
    try {
      const path = selectedWorkspace?.path || '';
      const res = await fetch(`/api/process/status?path=${encodeURIComponent(path)}`);
      const data = await res.json();
      if (data.success && data.status) {
        setDevStatus(data.status);
      }
    } catch (err) {
      console.error('Gagal mengambil status proses:', err);
    }
  };

  // Drag resizer logic (Desktop)
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isDragging) return;
      const leftOffset = isSidebarOpen ? 256 : 40;
      const totalWidth = window.innerWidth - leftOffset;
      const relX = e.clientX - leftOffset;
      const pct = Math.min(Math.max((relX / totalWidth) * 100, 15), 85);
      setChatWidthPercent(pct);
    };
    const handleMouseUp = () => setIsDragging(false);

    if (isDragging) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
      document.body.style.cursor = 'col-resize';
      document.body.style.userSelect = 'none';
    } else {
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    }
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging, isSidebarOpen]);

  const handleSelectWorkspace = async (repo: RepoProject, branchPath?: string) => {
    setSelectedRepo(repo);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('artastudio_last_repo_id', repo.id);
      } catch {}
    }
    const targetBranch = branchPath
      ? repo.branches.find((b) => b.path === branchPath)
      : repo.branches.find((b) => b.isCurrent) ||
        repo.branches.find((b) => b.name === 'main') ||
        repo.branches.find((b) => b.name === 'master') ||
        repo.branches.find((b) => b.name === 'bowhead') ||
        repo.branches[0];
    const targetPath = targetBranch?.path || repo.defaultPath;
    setSelectedBranchPath(targetPath);
    fetchCommits(targetPath);
    setSelectedRoutePath('/');

    // 1. Isolasi Chat
    const projectSessionId = `ws_${repo.id.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('artastudio_active_session_id', projectSessionId);
      } catch {}
    }
    fetchChatHistory(projectSessionId);

    // 2. Isolasi Dev Server & Preview
    try {
      const statusRes = await fetch(`/api/process/status?projectPath=${encodeURIComponent(targetPath)}`);
      const statusData = await statusRes.json();
      if (statusData.status && statusData.status.status === 'running') {
        setDevStatus(statusData.status);
        if (!hasManualPortOverride(targetPath)) {
          if (statusData.status.port) setManualPortInput(String(statusData.status.port));
          if (statusData.status.url) setPreviewUrl(statusData.status.url);
        }
      } else {
        const idLower = (repo.name || repo.id || '').toLowerCase();
        const autoPort = idLower.includes('artaloka') ? 5199 : idLower.includes('tahqiq') ? 3000 : 5173;

        fetch('/api/process/start', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ projectPath: targetPath, port: autoPort }),
        }).then(r => r.json()).then(startData => {
          if (startData.status || startData.instance) {
            const inst = startData.status || startData.instance;
            setDevStatus(inst);
            if (!hasManualPortOverride(targetPath)) {
              if (inst.port) setManualPortInput(String(inst.port));
              if (inst.url) setPreviewUrl(inst.url);
            }
          }
        }).catch(() => {});
      }
    } catch(e) {}

    updatePreviewUrl(repo, targetPath);
  };

  const handleSelectBranch = (repo: RepoProject, branchPath: string) => {
    setSelectedBranchPath(branchPath);
    fetchCommits(branchPath);
    updatePreviewUrl(repo, branchPath);
  };

  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!inputPrompt.trim() || isSendingPrompt) return;

    const text = inputPrompt.trim();
    setInputPrompt('');
    setIsSendingPrompt(true);

    const sessionId = selectedRepo ? `ws_${selectedRepo.id.replace(/[^a-zA-Z0-9_-]/g, '_')}` : 'default';

    // Jika WebSocket sedang tidak aktif, gunakan SSE stream sebagai fallback real-time
    if (!wsConnected && typeof EventSource !== 'undefined') {
      try {
        const es = new EventSource(`/api/chat/stream/${encodeURIComponent(sessionId)}`);
        es.onmessage = (evt) => {
          try {
            const sseData = JSON.parse(evt.data);
            if (sseData.type === 'message:new' || sseData.type === 'done') {
              const msg = sseData.message;
              if (msg) {
                setMessages((prev) => {
                  if (prev.some((m) => m.id === msg.id)) {
                    return prev.map((m) => (m.id === msg.id ? { ...m, ...msg } : m));
                  }
                  return [...prev, msg];
                });
              }
              if (sseData.type === 'done') es.close();
            } else if (sseData.type === 'text_delta') {
              setMessages((prev) => {
                const updated = prev.map((m) =>
                  m.id === sseData.message?.id
                    ? {
                        ...m,
                        text: sseData.accumulated ?? (m.text + (sseData.delta || '')),
                        status: sseData.message?.status,
                      }
                    : m
                );
                localDB.saveChatSession(sessionId, selectedRepo?.id || 'default', updated).catch(() => {});
                return updated;
              });
            } else if (sseData.type === 'status') {
              setMessages((prev) => {
                const updated = prev.map((m) =>
                  m.id === (sseData.assistantMsg?.id || sseData.message?.id)
                    ? {
                        ...m,
                        status: sseData.status,
                        statusMessage: typeof sseData.message === 'string' ? sseData.message : undefined,
                        actionLogs: sseData.actionLogs || sseData.assistantMsg?.actionLogs || m.actionLogs,
                      }
                    : m
                );
                localDB.saveChatSession(sessionId, selectedRepo?.id || 'default', updated).catch(() => {});
                return updated;
              });
            } else if (sseData.type === 'action_log') {
              const targetId = sseData.messageId || sseData.id || sseData.message?.id;
              if (targetId) {
                setMessages((prev) => {
                  const updated = prev.map((m) => {
                    if (m.id !== targetId) return m;
                    let updatedLogs = sseData.actionLogs ? [...sseData.actionLogs] : [...(m.actionLogs || [])];
                    if (!sseData.actionLogs && sseData.actionLog) {
                      const idx = updatedLogs.findIndex((l: AIActionLog) => l.id === sseData.actionLog.id);
                      if (idx >= 0) {
                        updatedLogs[idx] = sseData.actionLog;
                      } else {
                        updatedLogs.push(sseData.actionLog);
                      }
                    }
                    return {
                      ...m,
                      actionLogs: updatedLogs,
                    };
                  });
                  localDB.saveChatSession(sessionId, selectedRepo?.id || 'default', updated).catch(() => {});
                  return updated;
                });
              }
            }
          } catch {}
        };
        es.onerror = () => es.close();
      } catch {}
    }

    try {
      const res = await fetch('/api/chat/message', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId,
          text,
          projectPath: selectedBranchPath || selectedRepo?.defaultPath || "",
          previewUrl: previewContext?.url || previewUrl,
          engineMode: (() => {
            try {
              const cfg = localStorage.getItem('artastudio_ai_config');
              if (cfg) return JSON.parse(cfg).mode || 'opencode';
            } catch(e) {}
            return 'opencode';
          })(),
        }),
      });
      const data = await res.json();
      if (data.success) {
        if (data.userMessage && data.assistantMessage) {
          setMessages((prev) => {
            const hasUser = prev.some((m) => m.id === data.userMessage.id);
            const hasAssistant = prev.some((m) => m.id === data.assistantMessage.id);
            let next = [...prev];
            if (!hasUser) next.push(data.userMessage);
            if (!hasAssistant) {
              next.push(data.assistantMessage);
            } else {
              next = next.map((m) =>
                m.id === data.assistantMessage.id ? { ...data.assistantMessage, ...m } : m
              );
            }
            localDB.saveChatSession(sessionId, selectedRepo?.id || 'default', next).catch(() => {});
            return next;
          });
        }
      }
    } catch (err) {
      console.error('Gagal mengirim pesan chat:', err);
    } finally {
      setIsSendingPrompt(false);
    }
  };

  const handleTriggerAutoFix = async (errorId: string) => {
    setIsAutoFixing(true);
    try {
      const res = await fetch('/api/sensor/auto-fix', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ errorId }),
      });
      const data = await res.json();
      if (data.success && data.prompt) {
        setIsChatOpen(true);
        window.dispatchEvent(
          new CustomEvent('artastudio:terminal:input', {
            detail: { text: data.prompt },
          })
        );
      }
    } catch (err) {
      console.error('Gagal memicu auto-fix:', err);
    } finally {
      setIsAutoFixing(false);
    }
  };

  const handleOpenSecurityAudit = async () => {
    const targetPath = selectedBranchPath || selectedRepo?.defaultPath || "";
    setIsSecurityModalOpen(true);
    setSecurityReport(null);
    setIsLoadingSecurity(true);
    try {
      const res = await fetch(
        `/api/security/audit?projectPath=${encodeURIComponent(targetPath)}&_t=${Date.now()}`,
        {
          cache: 'no-store',
          headers: {
            'Cache-Control': 'no-cache, no-store, must-revalidate',
            Pragma: 'no-cache',
          },
        }
      );
      const data = await res.json();
      if (data.success && data.report) {
        setSecurityReport(data.report);
      }
    } catch (err) {
      console.error('Gagal menjalankan security audit:', err);
    } finally {
      setIsLoadingSecurity(false);
    }
  };

  const handleTriggerDeploy = async () => {
    if (!selectedWorkspace || isDeploying) return;
    setIsDeploying(true);
    try {
      const res = await fetch('/api/deploy/trigger', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectPath: selectedWorkspace.path }),
      });
      const data = await res.json();
      if (data.success) {
        setDeployNotification('Edge deployment dimulai...');
      }
    } catch (err) {
      console.error('Gagal memicu deployment:', err);
      setIsDeploying(false);
    }
  };

  // Convert commits to CommitItem for timeline cards (Standar Lovable Image 2)
  const commitItems: CommitItem[] = commits.map((c) => ({
    id: c.hash,
    hash: c.hash,
    shortHash: c.shortHash || c.hash.slice(0, 7),
    message: c.message,
    author: c.author || 'Developer',
    timestamp: c.date || 'Baru saja',
    branch: activeBranch?.name || 'main',
    filesChanged: 2,
    additions: 12,
    deletions: 3,
    isGitHubSync: true,
    source: 'github' as const,
  }));

  // Filter workspaces for mobile projects list
  const filteredWorkspaces = workspaces.filter((repo) => {
    const q = searchProjectQuery.toLowerCase().trim();
    const matchesSearch =
      !q ||
      repo.name.toLowerCase().includes(q) ||
      repo.framework.toLowerCase().includes(q) ||
      repo.repoUrl.toLowerCase().includes(q);
    if (!matchesSearch) return false;
    if (showRunningOnly) {
      const isRunning =
        devStatus?.status === 'running' &&
        (devStatus.projectPath === repo.defaultPath || selectedRepo?.id === repo.id);
      return isRunning;
    }
    return true;
  });

  return (
    <div className="flex flex-col h-screen w-screen bg-[#0b0f17] text-slate-100 font-sans select-none overflow-hidden">
      {/* ========================================================
          MOBILE VIEW ARCHITECTURE (< 768px - Standar Lovable Mobile)
          ======================================================== */}
      {isMobileScreen ? (
        <div className="h-full w-full flex flex-col relative overflow-hidden bg-[#0b0f17]">
          {/* 1. MOBILE VIEW: PREVIEW (Layar Preview Penuh 1:1 Lovable) */}
          <div className={`h-full w-full flex flex-col relative overflow-hidden bg-[#0b0f17] ${mobileView === 'preview' ? 'flex' : 'hidden'}`}>
            <div className="h-full w-full flex flex-col relative overflow-hidden bg-[#0b0f17]">
              {/* Minimalist Top Header */}
              <header className="h-12 border-b border-slate-800/80 bg-[#0c121e]/95 backdrop-blur-md px-3 flex items-center justify-between shrink-0 z-20">
                {/* Left: Button to Switch to Projects List */}
                <button
                  onClick={() => setMobileView('projects')}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-900/90 border border-slate-800 text-xs text-slate-200 hover:border-slate-700 active:scale-95 transition-all shadow-sm"
                  title="Lihat Semua Proyek"
                >
                  <LayoutGrid className="w-3.5 h-3.5 text-amber-400" />
                  <span className="font-bold text-xs truncate max-w-[120px]">
                    {selectedRepo?.name || 'Proyek'}
                  </span>
                </button>

                {/* Center: Route Switcher Pill & Manual Port Pill */}
                <div className="flex items-center gap-1.5">
                  <div className="relative">
                    <button
                      onClick={() => setIsMobileRouteOpen(!isMobileRouteOpen)}
                      className="flex items-center gap-1.5 text-[11px] font-mono text-slate-300 bg-slate-950/80 px-2.5 py-1 rounded-full border border-slate-800 active:scale-95 transition-all shadow-inner"
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                      <span className="truncate max-w-[80px] sm:max-w-[110px]">
                        {currentProjectRoutes.find((r) => r.path === selectedRoutePath)?.label || selectedRoutePath}
                      </span>
                      <span className="text-[9px] text-slate-500">▾</span>
                    </button>
                  </div>

                  {/* Manual Port Pill on Mobile */}
                  <div className="flex items-center gap-1 bg-slate-950/80 border border-slate-800 rounded-full px-2 py-0.5 text-[10px] font-mono shadow-inner focus-within:border-amber-500/80">
                    <span className="text-slate-500 font-semibold">:</span>
                    <input
                      type="text"
                      value={manualPortInput}
                      onChange={(e) => setManualPortInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          applyManualPortOrUrl(manualPortInput);
                        }
                      }}
                      placeholder={previewContext?.port ? String(previewContext.port) : '8082'}
                      className="w-10 bg-transparent text-amber-300 placeholder-slate-600 focus:outline-none text-[10px]"
                      title="Ketik port (Enter)"
                    />
                    <button
                      type="button"
                      onClick={() => applyManualPortOrUrl(manualPortInput)}
                      className="text-[9px] font-bold text-amber-400 active:scale-90"
                      title="Terapkan"
                    >
                      Go
                    </button>
                  </div>
                </div>

                {/* Right: Live Preview Toggle, Refresh, External Tab & Studio Hub */}
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setIsPreviewPaused((prev) => !prev)}
                    className={`p-1.5 rounded-lg border text-xs flex items-center gap-1 transition-all active:scale-95 ${
                      !isPreviewPaused
                        ? 'bg-emerald-950/50 border-emerald-700/60 text-emerald-300'
                        : 'bg-rose-950/50 border-rose-700/60 text-rose-300'
                    }`}
                    title={!isPreviewPaused ? 'Matikan Preview' : 'Nyalakan Preview'}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        !isPreviewPaused ? 'bg-emerald-400 animate-pulse' : 'bg-rose-500'
                      }`}
                    />
                    {!isPreviewPaused ? (
                      <Pause className="w-3.5 h-3.5" />
                    ) : (
                      <Play className="w-3.5 h-3.5 fill-current" />
                    )}
                  </button>
                  <button
                    onClick={() => {
                      setIsPreviewPaused(false);
                      const iframe = document.getElementById('preview-iframe-mobile') as HTMLIFrameElement;
                      if (iframe) iframe.src = previewUrl;
                    }}
                    className="p-1.5 rounded-lg bg-slate-900/90 border border-slate-800 text-slate-400 hover:text-white active:scale-95 transition-all"
                    title="Muat Ulang Iframe"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                  </button>
                  <a
                    href={previewUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="p-1.5 rounded-lg bg-slate-900/90 border border-slate-800 text-slate-400 hover:text-white active:scale-95 transition-all"
                    title="Buka di Tab Baru"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                  <button
                    onClick={() => setIsProjectHubOpen(true)}
                    className="p-1.5 rounded-lg bg-slate-900/90 border border-slate-800 text-slate-400 hover:text-white active:scale-95 transition-all"
                    title="Pengaturan Proyek & Cloud (Lainnya)"
                  >
                    <Settings className="w-3.5 h-3.5" />
                  </button>
                </div>
              </header>

              {/* Mobile Route Dropdown Drawer */}
              {isMobileRouteOpen && (
                <div className="absolute top-13 left-3 right-3 z-50 bg-[#0a0f19] border border-slate-800 rounded-xl shadow-2xl p-2 max-h-72 overflow-y-auto space-y-1 backdrop-blur-lg animate-in fade-in">
                  <div className="flex items-center justify-between px-2 py-1 text-[11px] font-bold text-slate-400 border-b border-slate-800/80 mb-1">
                    <span>Pilih Halaman / Rute</span>
                    <button onClick={() => setIsMobileRouteOpen(false)} className="text-slate-500 hover:text-white">✕</button>
                  </div>
                  {currentProjectRoutes.map((r) => (
                    <button
                      key={r.path}
                      onClick={() => {
                        setSelectedRoutePath(r.path);
                        setIsMobileRouteOpen(false);
                        setIsPreviewPaused(false);
                        const base = previewUrl.split('/')[0] + '//' + previewUrl.split('/')[2];
                        const target = `${base}${r.path}`;
                        setPreviewUrl(target);
                        const iframe = document.getElementById('preview-iframe-mobile') as HTMLIFrameElement;
                        if (iframe) iframe.src = target;
                      }}
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between transition-colors ${
                        selectedRoutePath === r.path
                          ? 'bg-amber-500/15 text-amber-300 font-semibold border border-amber-500/30'
                          : 'text-slate-300 hover:bg-slate-900 hover:text-white'
                      }`}
                    >
                      <span>{r.label}</span>
                      <code className="text-[10px] font-mono text-slate-500">{r.path}</code>
                    </button>
                  ))}
                </div>
              )}

              {/* Edge-to-Edge Full Screen Preview (100% Layar HP, Tanpa Bezel Ganda Oranye) */}
              <div className="flex-1 w-full h-full relative overflow-hidden bg-white">
                {isPreviewPaused ? (
                  <div className="w-full h-full flex flex-col items-center justify-center p-6 bg-[#080d18] text-center select-none">
                    <div className="w-14 h-14 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-center text-rose-400 shadow-xl mb-4 relative">
                      <Pause className="w-7 h-7" />
                      <span className="absolute -top-1 -right-1 w-3 h-3 bg-rose-500 rounded-full border-2 border-[#080d18]" />
                    </div>
                    <h3 className="text-base font-semibold text-white mb-1">Live Preview Dimatikan</h3>
                    <p className="text-xs text-slate-400 max-w-xs mb-6">
                      Hemat memori & CPU. Iframe dinonaktifkan untuk menghentikan beban re-rendering latar belakang.
                    </p>
                    <div className="flex flex-col gap-2.5 w-full max-w-xs">
                      <button
                        type="button"
                        onClick={() => setIsPreviewPaused(false)}
                        className="w-full py-2.5 px-4 rounded-xl text-xs bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-bold flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20 active:scale-95 transition-all cursor-pointer"
                      >
                        <Play className="w-4 h-4 fill-current" />
                        <span>Nyalakan Preview</span>
                      </button>
                      {devStatus?.status === 'running' && (
                        <button
                          type="button"
                          onClick={handleStopDevServer}
                          disabled={isStoppingDev}
                          className="w-full py-2 px-4 rounded-xl text-xs bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 flex items-center justify-center gap-2 active:scale-95 transition-all disabled:opacity-50 cursor-pointer"
                        >
                          <Square className="w-3.5 h-3.5 fill-current" />
                          <span>{isStoppingDev ? 'Menghentikan...' : 'Stop Dev Server'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <>
                    <iframe
                      id="preview-iframe-mobile"
                      src={previewUrl}
                      title="ArtaStudio Mobile Preview"
                      className="w-full h-full border-0 block"
                      sandbox="allow-same-origin allow-scripts allow-forms allow-popups"
                    />
                    {/* Pengganti halaman error browser saat server preview mati */}
                    <PreviewOfflineOverlay
                      compact
                      state={previewServerState}
                      context={previewContext}
                      previewUrl={previewUrl}
                      onStartServer={handleStartServerFromPreview}
                      onRetry={handleRetryPreview}
                    />
                  </>
                )}
              </div>

              {/* Floating Bottom Bar (Standar Lovable Image 3) */}
              <div className="fixed bottom-4 left-3 right-3 z-40 flex items-center justify-between pointer-events-none">
                {/* Left: Chat Pill */}
                <button
                  onClick={() => setMobileView('chat')}
                  className="pointer-events-auto flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-slate-900/95 hover:bg-slate-800 text-slate-100 border border-slate-700/80 shadow-2xl backdrop-blur-md text-xs font-semibold active:scale-95 transition-all"
                >
                  <ChevronLeft className="w-3.5 h-3.5 text-amber-400" />
                  <span>Chat</span>
                  {messages.length > 0 && (
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                  )}
                </button>

                {/* Center: Controls Pill (Mic, Reload, Route) */}
                <div className="pointer-events-auto flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-slate-900/95 border border-slate-700/80 shadow-2xl backdrop-blur-md">
                  <button
                    onClick={() => {
                      setInputPrompt('Tolong analisis dan perbaiki tampilan komponen ini');
                      setMobileView('chat');
                    }}
                    title="Perintah Suara / Cepat"
                    className="p-1 rounded-full text-slate-300 hover:text-amber-400 hover:bg-slate-800 transition-colors"
                  >
                    <Mic className="w-3.5 h-3.5" />
                  </button>
                  <div className="w-px h-3 bg-slate-700" />
                  <button
                    onClick={() => {
                      const iframe = document.getElementById('preview-iframe-mobile') as HTMLIFrameElement;
                      if (iframe) iframe.src = previewUrl;
                    }}
                    title="Muat Ulang Halaman"
                    className="p-1 rounded-full text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                  </button>
                  <div className="w-px h-3 bg-slate-700" />
                  <button
                    onClick={() => setIsMobileRouteOpen(!isMobileRouteOpen)}
                    title="Pilih Rute"
                    className="p-1 rounded-full text-slate-300 hover:text-amber-400 hover:bg-slate-800 transition-colors text-xs"
                  >
                    <span className="text-[11px]">📄</span>
                  </button>
                </div>

                {/* Right: Publish Pill (Memicu Security Pre-Flight Modal) */}
                <button
                  onClick={handleOpenSecurityAudit}
                  disabled={isDeploying}
                  className="pointer-events-auto flex items-center gap-1.5 px-4 py-2 rounded-full bg-gradient-to-r from-blue-600 via-indigo-600 to-amber-500 hover:from-blue-500 hover:to-amber-400 text-white font-bold text-xs shadow-xl shadow-indigo-500/25 active:scale-95 transition-all disabled:opacity-50"
                >
                  <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                  <span>Publish</span>
                </button>
              </div>
            </div>
          </div>

          {/* 2. MOBILE VIEW: CHAT AI (Layar Chat Penuh 1:1 Lovable Image 2) */}
          <div className={`h-full w-full flex flex-col relative overflow-hidden bg-[#0b0f17] ${mobileView === 'chat' ? 'flex' : 'hidden'}`}>
            <div className="h-full w-full flex flex-col relative overflow-hidden bg-[#0b0f17]">
              {/* Header: Tombol ✕, Dropdown Proyek di tengah, Tombol > di kanan */}
              <header className="h-12 border-b border-slate-800/80 bg-[#0c121e]/95 backdrop-blur-md px-3 flex items-center justify-between shrink-0 z-20">
                <button
                  onClick={() => setMobileView('preview')}
                  className="p-1.5 rounded-lg bg-slate-900/90 border border-slate-800 text-slate-400 hover:text-white active:scale-95 transition-all"
                  title="Tutup Terminal & Kembali ke Preview"
                >
                  <X className="w-4 h-4" />
                </button>

                <div className="flex items-center gap-1.5">
                  <select
                    value={selectedRepo?.id || ''}
                    onChange={(e) => {
                      const repo = workspaces.find((w) => w.id === e.target.value);
                      if (repo) handleSelectWorkspace(repo);
                    }}
                    className="bg-slate-900/90 text-xs font-bold text-slate-200 border border-slate-700/80 rounded-xl px-2.5 py-1 focus:outline-none focus:border-amber-500 max-w-[150px] truncate cursor-pointer"
                  >
                    {workspaces.map((repo) => (
                      <option key={repo.id} value={repo.id}>
                        {repo.name}
                      </option>
                    ))}
                  </select>
                  {activeBranch?.name && (
                    <button
                      type="button"
                      onClick={() => {
                        setProjectHubInitialTab('git');
                        setIsProjectHubOpen(true);
                      }}
                      title="Buka Pengaturan Git & GitHub"
                      className="text-[10px] font-mono text-amber-400 bg-slate-950 hover:bg-slate-800 px-1.5 py-0.5 rounded border border-slate-800 hover:border-amber-500/40 transition-colors cursor-pointer flex items-center gap-1"
                    >
                      <span>🌿</span>
                      <span>{activeBranch.name}</span>
                    </button>
                  )}
                </div>

                <button
                  onClick={() => setMobileView('preview')}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-400 hover:bg-amber-500/25 active:scale-95 text-xs font-semibold transition-all"
                  title="Lihat Pratinjau Langsung"
                >
                  <span>Preview</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </header>

              {/* Pure Native Terminal Swarm for Mobile Screen */}
              <div className="flex-1 w-full h-full overflow-hidden flex flex-col bg-[#0a0f19]">
                <UniversalAgentTerminal
                  projectPath={selectedBranchPath || selectedRepo?.defaultPath || ''}
                  projectName={selectedRepo?.name || 'Workspace'}
                  wsConnected={wsConnected}
                />
              </div>
            </div>
          </div>

          <div className={`h-full w-full flex flex-col relative overflow-hidden bg-[#0b0f17] ${mobileView === 'projects' ? 'flex' : 'hidden'}`}>
            <div className="h-full w-full flex flex-col relative overflow-hidden bg-[#0b0f17]">
              {/* Top Section: Header & Search/Filter */}
              <div className="px-4 pt-4 pb-2 shrink-0">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <h1 className="text-2xl font-black tracking-tight text-white">Projects</h1>
                    <span className="text-xs font-mono font-semibold px-2 py-0.5 rounded-full bg-slate-800 text-slate-400 border border-slate-700">
                      {workspaces.length}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setIsAddProjectOpen(true)}
                      className="p-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-400 hover:text-white active:scale-95 transition-all"
                      title="Tambah Proyek"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setIsProjectHubOpen(true)}
                      className="p-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-400 hover:text-white active:scale-95 transition-all"
                      title="Pengaturan Studio"
                    >
                      <Settings className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Search & Filter Bar */}
                <div className="flex items-center gap-2">
                  <div className="flex-1 relative flex items-center">
                    <Search className="w-3.5 h-3.5 absolute left-3 text-slate-500 pointer-events-none" />
                    <input
                      type="text"
                      value={searchProjectQuery}
                      onChange={(e) => setSearchProjectQuery(e.target.value)}
                      placeholder="Cari proyek atau framework..."
                      className="w-full bg-slate-900/90 border border-slate-800 rounded-xl pl-9 pr-7 py-2 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-amber-500 transition-colors shadow-inner"
                    />
                    {searchProjectQuery && (
                      <button
                        onClick={() => setSearchProjectQuery('')}
                        className="absolute right-2.5 text-slate-500 hover:text-slate-300 text-xs"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                  <button
                    onClick={() => setShowRunningOnly(!showRunningOnly)}
                    className={`p-2 rounded-xl border transition-colors ${
                      showRunningOnly
                        ? 'bg-amber-500/20 border-amber-500/50 text-amber-400'
                        : 'bg-slate-900/90 border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                    title="Filter server aktif"
                  >
                    <Filter className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Projects Card List */}
              <div className="flex-1 overflow-y-auto px-4 pb-32 space-y-2.5 pt-2">
                {filteredWorkspaces.length === 0 ? (
                  <div className="text-center py-12 px-4">
                    <p className="text-slate-400 text-xs">Tidak ada proyek yang sesuai pencarian.</p>
                    <button
                      onClick={() => {
                        setSearchProjectQuery('');
                        setShowRunningOnly(false);
                      }}
                      className="mt-2 text-xs text-amber-400 underline font-medium"
                    >
                      Reset filter
                    </button>
                  </div>
                ) : (
                  filteredWorkspaces.map((repo) => {
                    const isSelected = selectedRepo?.id === repo.id;
                    const isRunning =
                      devStatus?.status === 'running' &&
                      (devStatus.projectPath === repo.defaultPath || isSelected);

                    return (
                      <div
                        key={repo.id}
                        onClick={() => {
                          handleSelectWorkspace(repo);
                          setMobileView('preview');
                        }}
                        className={`rounded-2xl p-3.5 border transition-all cursor-pointer relative active:scale-[0.98] ${
                          isSelected
                            ? 'bg-slate-900/95 border-amber-500/60 shadow-lg shadow-amber-500/10 ring-1 ring-amber-500/30'
                            : 'bg-slate-900/60 border-slate-800/80 hover:bg-slate-800/60 hover:border-slate-700/80'
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          {/* Framework / Project Avatar */}
                          <div
                            className={`w-11 h-11 rounded-xl flex items-center justify-center text-sm font-black shrink-0 shadow-md ${
                              isSelected
                                ? 'bg-gradient-to-tr from-amber-500 to-indigo-600 text-slate-950 shadow-amber-500/20'
                                : 'bg-slate-800 border border-slate-700 text-amber-400'
                            }`}
                          >
                            {repo.name.slice(0, 2).toUpperCase()}
                          </div>

                          {/* Project Info */}
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-1 mb-1">
                              <h3 className="font-extrabold text-sm text-white truncate tracking-tight">
                                {repo.name}
                              </h3>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <Pin
                                  className={`w-3.5 h-3.5 ${
                                    isSelected ? 'text-amber-400 fill-amber-400' : 'text-slate-600'
                                  }`}
                                />
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (confirm(`Hapus ${repo.name} dari daftar proyek ArtaStudio?`)) {
                                      fetch('/api/workspaces/remove', {
                                        method: 'POST',
                                        headers: { 'Content-Type': 'application/json' },
                                        body: JSON.stringify({ projectPath: repo.defaultPath }),
                                      }).then(() => fetchWorkspaces());
                                    }
                                  }}
                                  className="text-slate-500 hover:text-red-400 p-0.5 rounded transition-colors"
                                  title="Hapus proyek"
                                >
                                  <MoreVertical className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>

                            {/* Framework & Branch */}
                            <div className="flex items-center gap-2 text-xs text-slate-400 mb-2">
                              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800 text-indigo-400 border border-slate-700/60">
                                {repo.framework}
                              </span>
                              <span className="text-[11px] font-mono text-slate-400 flex items-center gap-1">
                                🌿 {repo.branches.find((b) => b.isCurrent)?.name || repo.branches[0]?.name || 'main'}
                              </span>
                            </div>

                            {/* Timestamp & Dev Status */}
                            <div className="flex items-center justify-between pt-2 border-t border-slate-800/60 text-[10px] text-slate-500 font-mono">
                              <span className="truncate max-w-[170px] text-slate-400">
                                {repo.repoUrl || repo.defaultPath}
                              </span>
                              <div className="flex items-center gap-1">
                                {isRunning ? (
                                  <span className="text-emerald-400 flex items-center gap-1 font-semibold">
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                                    Aktif
                                  </span>
                                ) : (
                                  <span className="text-slate-500">2 mnt lalu</span>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Floating Action Button: + Proyek baru (Standar Lovable Image 4) */}
              <button
                onClick={() => setIsAddProjectOpen(true)}
                className="fixed bottom-20 right-4 z-40 px-4 py-2.5 rounded-full bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-extrabold text-xs shadow-xl shadow-amber-500/20 flex items-center gap-2 active:scale-95 transition-all"
              >
                <Plus className="w-4 h-4 stroke-[3]" />
                <span>Proyek baru</span>
              </button>

              {/* Floating Bottom Dock Pill (Standar Lovable Image 4) */}
              <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 flex items-center gap-1 bg-slate-900/95 backdrop-blur-md border border-slate-700/80 shadow-2xl rounded-full p-1.5">
                <button
                  onClick={() => setMobileView('projects')}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20"
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  <span>Projects</span>
                </button>

                <button
                  onClick={() => setMobileView('chat')}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all text-slate-400 hover:text-white"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Chat</span>
                </button>

                <button
                  onClick={() => setMobileView('preview')}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all text-slate-400 hover:text-white"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Preview</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* ========================================================
            DESKTOP VIEW ARCHITECTURE (>= 768px Full Studio Workspace)
            ======================================================== */
        <>
          {/* Top Header */}
          <header className="h-14 border-b border-slate-800/80 bg-[#0f172a]/90 backdrop-blur-md px-4 flex items-center justify-between shrink-0 z-20">
            {/* ArtaStudio Brand Logo & Window Manager Dropdown */}
            <div className="relative" ref={windowMenuRef}>
              <button
                type="button"
                onClick={() => setIsWindowMenuOpen((prev) => !prev)}
                className="flex items-center gap-3 p-1.5 -ml-1.5 rounded-xl hover:bg-slate-800/80 border border-transparent hover:border-slate-700/60 transition-all cursor-pointer group text-left"
                title="Klik untuk Pengaturan Jendela, Ukuran Layar & Simpan Tata Letak"
              >
                <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-amber-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-amber-500/10 group-hover:scale-105 transition-transform shrink-0">
                  <svg className="w-5 h-5 text-slate-950 font-black fill-current" viewBox="0 0 24 24">
                    <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" />
                  </svg>
                </div>
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-extrabold text-base tracking-tight text-white group-hover:text-amber-300 transition-colors">
                      ArtaStudio
                    </span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 text-slate-400 group-hover:text-amber-400 transition-transform duration-200 ${
                        isWindowMenuOpen ? 'rotate-180 text-amber-400' : ''
                      }`}
                    />
                  </div>
                  <p className="text-[10px] text-slate-400 hidden sm:flex items-center gap-1 font-mono">
                    <span className="text-amber-400/90 font-semibold">
                      {isFullscreen ? 'Layar Penuh' : `Split ${Math.round(chatWidthPercent)}%`}
                    </span>
                    <span className="text-slate-600">•</span>
                    <span className="text-slate-400 group-hover:text-slate-200">Menu Jendela</span>
                  </p>
                </div>
              </button>

              {/* Window Manager Dropdown Popover */}
              {isWindowMenuOpen && (
                <div className="absolute top-full left-0 mt-2 w-84 bg-[#0f172a] border border-slate-700/80 rounded-xl shadow-2xl z-50 p-3.5 flex flex-col gap-2.5 backdrop-blur-xl animate-in fade-in slide-in-from-top-2 duration-150">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-2 px-1">
                    <div className="flex items-center gap-2">
                      <Layout className="w-4 h-4 text-amber-400" />
                      <span className="text-xs font-bold text-slate-200">
                        {isDesktopApp ? 'Pengaturan Jendela AppImage' : 'Pengaturan Jendela & Layar'}
                      </span>
                    </div>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800 text-amber-300 border border-slate-700">
                      {isDesktopApp ? 'Desktop AppImage' : isFullscreen ? 'Layar Penuh' : 'Standar'}
                    </span>
                  </div>

                  {/* Reset to Normal Split / Keluar Fullscreen (Hero Action) */}
                  <div className="grid grid-cols-1 gap-1.5">
                    <button
                      type="button"
                      onClick={handleResetLayout}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 text-xs font-semibold transition-all group cursor-pointer shadow-sm"
                      title={
                        isDesktopApp
                          ? 'Bebaskan AppImage dari Full Screen, kembalikan ukuran window normal (1440x900) dan split 45:55'
                          : 'Kembalikan ukuran terminal & preview ke normal seimbang (split 45:55) dan keluar dari full screen'
                      }
                    >
                      <div className="flex items-center gap-2">
                        <RotateCcw className="w-4 h-4 text-amber-400 group-hover:-rotate-45 transition-transform" />
                        <span>Kembalikan Ukuran Normal</span>
                      </div>
                      <span className="text-[10px] font-mono opacity-80">
                        {isDesktopApp ? '1440x900' : 'Split 45%'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={handleToggleFullscreen}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-lg bg-slate-800/80 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-medium transition-all cursor-pointer"
                    >
                      <div className="flex items-center gap-2">
                        {isFullscreen ? (
                          <Minimize2 className="w-4 h-4 text-rose-400" />
                        ) : (
                          <Maximize2 className="w-4 h-4 text-indigo-400" />
                        )}
                        <span>
                          {isFullscreen
                            ? isDesktopApp
                              ? 'Keluar Layar Penuh AppImage'
                              : 'Keluar Layar Penuh (Exit Fullscreen)'
                            : isDesktopApp
                            ? 'Mode Layar Penuh AppImage'
                            : 'Mode Layar Penuh (Fullscreen)'}
                        </span>
                      </div>
                      <span className="text-[10px] font-mono text-slate-400">
                        {isFullscreen ? 'Esc' : 'F11'}
                      </span>
                    </button>

                    {isDesktopApp && (
                      <button
                        type="button"
                        onClick={handleDesktopMinimize}
                        className="w-full flex items-center justify-between px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white text-xs transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-2">
                          <Minus className="w-4 h-4 text-slate-400" />
                          <span>Minimize AppImage ke Taskbar</span>
                        </div>
                        <span className="text-[10px] font-mono text-slate-500">Minimize</span>
                      </button>
                    )}
                  </div>

                  {/* Quick Layout Presets */}
                  <div className="border-t border-slate-800/80 pt-2 flex flex-col gap-1.5">
                    <span className="text-[11px] font-semibold text-slate-400 px-1">Tata Letak Cepat:</span>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setIsChatOpen(false);
                          setIsWindowMenuOpen(false);
                        }}
                        className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs text-slate-300 hover:text-white transition-colors cursor-pointer"
                        title="Minimize panel terminal & tampilkan live preview 100%"
                      >
                        <Monitor className="w-3.5 h-3.5 text-blue-400" />
                        <span>Fokus Preview</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setIsChatOpen(true);
                          setChatWidthPercent(80);
                          setIsWindowMenuOpen(false);
                        }}
                        className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs text-slate-300 hover:text-white transition-colors cursor-pointer"
                        title="Perbesar panel terminal AI ke 80% layar"
                      >
                        <Maximize2 className="w-3.5 h-3.5 text-amber-400" />
                        <span>Fokus Terminal</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setIsSidebarOpen((prev) => !prev)}
                        className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs text-slate-300 hover:text-white transition-colors cursor-pointer"
                      >
                        <span>Sidebar</span>
                        <span className={`text-[10px] px-1.5 py-0.2 rounded font-mono ${isSidebarOpen ? 'text-emerald-400 bg-emerald-950/60' : 'text-slate-500 bg-slate-800'}`}>
                          {isSidebarOpen ? 'Buka' : 'Tutup'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setIsChatOpen((prev) => !prev)}
                        className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs text-slate-300 hover:text-white transition-colors cursor-pointer"
                      >
                        <span>Terminal</span>
                        <span className={`text-[10px] px-1.5 py-0.2 rounded font-mono ${isChatOpen ? 'text-emerald-400 bg-emerald-950/60' : 'text-slate-500 bg-slate-800'}`}>
                          {isChatOpen ? 'Buka' : 'Tutup'}
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* Save & Restore Window Layout */}
                  <div className="border-t border-slate-800/80 pt-2 flex flex-col gap-1.5">
                    <span className="text-[11px] font-semibold text-slate-400 px-1">Simpan Ukuran Jendela:</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleSaveWindowLayout}
                        className="flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-950/50 hover:bg-emerald-900/60 border border-emerald-700/60 text-emerald-300 text-xs font-semibold transition-all cursor-pointer shadow-sm active:scale-95"
                        title="Simpan ukuran split dan posisi panel saat ini ke browser"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>Simpan Jendela</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleRestoreSavedLayout}
                        className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-amber-400 text-xs font-medium transition-all cursor-pointer"
                        title="Pulihkan ukuran jendela yang tersimpan sebelumnya"
                      >
                        Pulihkan
                      </button>
                    </div>
                  </div>

                  {/* Exit / Close Dropdown */}
                  <div className="border-t border-slate-800/80 pt-1.5 flex items-center justify-between px-1">
                    <button
                      type="button"
                      onClick={() => setIsWindowMenuOpen(false)}
                      className="text-[11px] text-slate-400 hover:text-slate-200 transition-colors cursor-pointer flex items-center gap-1"
                    >
                      <X className="w-3 h-3" />
                      <span>Tutup Menu</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        handleResetLayout();
                        setIsWindowMenuOpen(false);
                      }}
                      className="text-[11px] text-rose-400 hover:text-rose-300 transition-colors cursor-pointer flex items-center gap-1 font-medium"
                    >
                      <LogOut className="w-3 h-3" />
                      <span>Reset & Exit</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Project Selector & Status */}
            <div className="flex items-center gap-3">
              {/* Workspace & Branch dropdown */}
              <div className="relative flex items-center gap-2">
                <select
                  value={selectedRepo?.id || ''}
                  onChange={(e) => {
                    const repo = workspaces.find((w) => w.id === e.target.value);
                    if (repo) handleSelectWorkspace(repo);
                  }}
                  className="bg-slate-900/90 text-xs text-slate-200 border border-slate-700/60 rounded-md px-3 py-1.5 focus:outline-none focus:border-amber-500 transition-colors cursor-pointer max-w-[170px] truncate"
                >
                  {workspaces.map((repo) => (
                    <option key={repo.id} value={repo.id}>
                      {repo.name} ({repo.framework})
                    </option>
                  ))}
                </select>

                {selectedRepo && selectedRepo.branches && selectedRepo.branches.length > 1 && (
                  <select
                    value={activeBranch?.path || selectedBranchPath}
                    onChange={(e) => handleSelectBranch(selectedRepo, e.target.value)}
                    className="bg-slate-900/90 text-xs text-amber-400 font-mono border border-slate-700/60 rounded-md px-2.5 py-1.5 focus:outline-none focus:border-amber-500 transition-colors cursor-pointer max-w-[160px] truncate"
                    title="Pilih cabang / worktree aktif"
                  >
                    {selectedRepo.branches.map((b) => (
                      <option key={b.path} value={b.path}>
                        {b.name}{b.isCurrent ? ' (aktif)' : (b.name === 'main' || b.name === 'master') ? ' (default)' : ''}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {/* Dev Server Auto-Status Indicator (Clickable to sync preview to detected port) */}
              <button
                type="button"
                onClick={() => {
                  if (devStatus?.port) {
                    applyManualPortOrUrl(String(devStatus.port));
                  } else if (devStatus?.url) {
                    const portMatch = devStatus.url.match(/:(\d+)/);
                    if (portMatch) {
                      applyManualPortOrUrl(portMatch[1]);
                    } else {
                      applyManualPortOrUrl(devStatus.url);
                    }
                  }
                }}
                disabled={devStatus?.status !== 'running'}
                className={`text-xs px-3 py-1.5 rounded-md font-medium border flex items-center gap-1.5 transition-all ${
                  devStatus?.status === 'running'
                    ? 'bg-emerald-950/40 border-emerald-600/60 text-emerald-300 hover:bg-emerald-900/60 hover:border-emerald-500 cursor-pointer active:scale-95 shadow-sm'
                    : 'bg-slate-800/60 border-slate-700 text-slate-400 cursor-default'
                }`}
                title={
                  devStatus?.status === 'running'
                    ? `Server dev aktif di ${devStatus.url || `port :${devStatus.port}`}. Klik untuk sinkronkan preview ke port ini.`
                    : 'Memulai server dev otomatis...'
                }
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    devStatus?.status === 'running' ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400 animate-ping'
                  }`}
                />
                <span className="font-mono text-[11px]">
                  {devStatus?.status === 'running'
                    ? `Port :${devStatus.port || (devStatus.url ? devStatus.url.split(':')[2] : 'Aktif')}`
                    : 'Auto-Starting...'}
                </span>
                {devStatus?.status === 'running' && (
                  <span className="text-[9px] text-emerald-400/80 font-sans hidden sm:inline ml-0.5">
                    (Sinkron)
                  </span>
                )}
              </button>

              {/* WebSocket Badge */}
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] border border-slate-800 bg-slate-900/50">
                <span
                  className={`w-2 h-2 rounded-full ${
                    wsConnected ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]' : 'bg-amber-400 animate-ping'
                  }`}
                />
                <span className="text-slate-400 font-mono text-[10px]">
                  {wsConnected ? 'WS 4000' : 'Menyambung...'}
                </span>
              </div>

              {/* Deploy Button */}
              <button
                onClick={handleOpenSecurityAudit}
                disabled={isDeploying}
                className="text-xs px-3.5 py-1.5 rounded-md font-semibold bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 hover:from-amber-400 hover:to-amber-500 transition-all shadow-md shadow-amber-500/20 disabled:opacity-50 flex items-center gap-1.5"
              >
                {isDeploying ? (
                  <>
                    <svg className="animate-spin h-3.5 w-3.5" viewBox="0 0 24 24">
                      <circle
                        className="opacity-25"
                        cx="12"
                        cy="12"
                        r="10"
                        stroke="currentColor"
                        strokeWidth="4"
                        fill="none"
                      />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                    </svg>
                    Publikasi...
                  </>
                ) : (
                  'Publikasi ke Edge'
                )}
              </button>

              {/* Desktop AppImage Window Controls & Fullscreen Quick Exit Pill */}
              <div className="flex items-center gap-1 border-l border-slate-800/80 pl-2.5 ml-1">
                {isFullscreen && (
                  <button
                    type="button"
                    onClick={handleResetLayout}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/50 transition-all cursor-pointer shadow-sm animate-pulse"
                    title="Keluar dari Layar Penuh dan kembalikan ukuran normal (Esc / F11)"
                  >
                    <Minimize2 className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Keluar Full Mode</span>
                  </button>
                )}

                {isDesktopApp && (
                  <div className="flex items-center bg-slate-900 border border-slate-700/80 rounded-md overflow-hidden text-slate-400">
                    <button
                      type="button"
                      onClick={handleDesktopMinimize}
                      className="p-1.5 hover:bg-slate-800 hover:text-slate-200 transition-colors cursor-pointer"
                      title="Minimize AppImage ke taskbar"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={handleResetLayout}
                      className="p-1.5 hover:bg-slate-800 hover:text-amber-300 transition-colors cursor-pointer border-l border-slate-800"
                      title="Kembalikan ukuran normal jendela AppImage (1440x900)"
                    >
                      <RotateCcw className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={handleToggleFullscreen}
                      className="p-1.5 hover:bg-slate-800 hover:text-indigo-300 transition-colors cursor-pointer border-l border-slate-800"
                      title={isFullscreen ? "Keluar Layar Penuh (Esc)" : "Layar Penuh (F11)"}
                    >
                      {isFullscreen ? (
                        <Minimize2 className="w-3.5 h-3.5 text-rose-400" />
                      ) : (
                        <Maximize2 className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={handleDesktopClose}
                      className="p-1.5 hover:bg-rose-600 hover:text-white transition-colors cursor-pointer border-l border-slate-800"
                      title="Tutup AppImage"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          </header>

          {/* Main 3-Column Studio Workspace */}
          <div className="flex-1 flex overflow-hidden relative">
{/* Clean Workspace Header Bar (No overlapping absolute button) */}

            {/* Left Column: Workspace & Git Timeline */}
            {isSidebarOpen ? (
              <aside className="w-72 border-r border-slate-800/80 bg-[#0c121e]/90 flex flex-col shrink-0">
                <div className="p-3 border-b border-slate-800/60 flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
                    <span>Proyek</span>
                    <span className="text-[10px] font-mono text-slate-500 bg-slate-900 px-1.5 py-0.5 rounded border border-slate-800">
                      {workspaces.length}
                    </span>
                    <button
                      type="button"
                      onClick={() => setIsAddProjectOpen(true)}
                      title="Tambah Proyek Baru"
                      className="ml-auto px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/15 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 transition-colors"
                    >
                      + Tambah
                    </button>
                  </h3>
                  <button
                    onClick={() => setIsSidebarOpen(false)}
                    title="Tutup / Minimize Sidebar"
                    className="text-slate-500 hover:text-slate-300 p-1 rounded hover:bg-slate-800 transition-colors"
                  >
                    <ChevronsLeft className="w-4 h-4" />
                  </button>
                </div>

                {/* Project Workspaces List */}
                <div className="flex-1 overflow-y-auto p-2.5 space-y-2.5">
                  {workspaces.map((repo) => {
                    const isSelected = selectedRepo?.id === repo.id;
                    const currentRepoBranch = isSelected
                      ? activeBranch
                      : repo.branches.find((b) => b.isCurrent) ||
                        repo.branches.find((b) => b.name === 'main') ||
                        repo.branches.find((b) => b.name === 'master') ||
                        repo.branches.find((b) => b.name === 'bowhead') ||
                        repo.branches[0];

                    return (
                      <div
                        key={repo.id}
                        onClick={() => handleSelectWorkspace(repo)}
                        className={`rounded-lg p-3 transition-all border cursor-pointer ${
                          isSelected
                            ? 'bg-slate-900/95 border-amber-500/60 shadow-lg shadow-amber-500/5 ring-1 ring-amber-500/30'
                            : 'bg-slate-900/40 border-slate-800/80 hover:bg-slate-800/40 hover:border-slate-700/70'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span
                              className={`w-2 h-2 rounded-full shrink-0 ${
                                isSelected ? 'bg-amber-400 shadow-[0_0_8px_#f59e0b]' : 'bg-slate-600'
                              }`}
                            />
                            <span className="font-extrabold text-sm tracking-tight text-white group-hover:text-amber-400">
                              {repo.name}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800 text-indigo-400 border border-slate-700/60">
                              {repo.framework}
                            </span>
                            <button
                              type="button"
                              onClick={async (e) => {
                                e.stopPropagation();
                                if (confirm(`Hapus ${repo.name} dari daftar proyek ArtaStudio? (Berkas fisik tidak dihapus)`)) {
                                  await fetch('/api/workspaces/remove', {
                                    method: 'POST',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({ projectPath: repo.defaultPath }),
                                  });
                                  fetchWorkspaces();
                                }
                              }}
                              title="Hapus / Lepas dari daftar proyek"
                              className="text-slate-500 hover:text-red-400 hover:bg-slate-800 p-0.5 rounded transition-colors text-xs"
                            >
                              ✕
                            </button>
                          </div>
                        </div>

                        <div
                          className="mt-1.5 text-[11px] font-mono text-slate-400 truncate flex items-center gap-1.5"
                          title={repo.repoUrl}
                        >
                          <svg
                            className="w-3.5 h-3.5 text-slate-500 shrink-0"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth="2"
                              d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4"
                            />
                          </svg>
                          <span className="truncate hover:text-slate-200 select-all">{repo.repoUrl}</span>
                        </div>

                        {repo.branches && repo.branches.length > 0 && (
                          <div className="mt-2.5 pt-2 border-t border-slate-800/60">
                            <div className="flex items-center justify-between text-[10px] text-slate-400 mb-1.5">
                              <span className="font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                                <svg
                                  className="w-3 h-3 text-amber-500/80"
                                  fill="none"
                                  stroke="currentColor"
                                  viewBox="0 0 24 24"
                                >
                                  <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth="2"
                                    d="M7 20l4-16m2 16l4-16M6 9h14M4 15h14"
                                  />
                                </svg>
                                Cabang / Worktree
                              </span>
                              <span className="font-mono text-slate-500 bg-slate-950 px-1 py-0.2 rounded border border-slate-800">
                                {repo.branches.length} cabang
                              </span>
                            </div>

                            {repo.branches.length > 1 ? (
                              <div className="relative">
                                <select
                                  value={currentRepoBranch?.path || repo.defaultPath}
                                  onChange={(e) => {
                                    handleSelectWorkspace(repo, e.target.value);
                                  }}
                                  className="w-full bg-slate-950/90 text-xs text-amber-300 font-mono border border-slate-700/80 rounded-md px-2.5 py-1.5 focus:outline-none focus:border-amber-500 cursor-pointer transition-colors"
                                >
                                  {repo.branches.map((b) => (
                                    <option key={b.path} value={b.path}>
                                      {b.name}
                                      {b.isCurrent ? ' (aktif)' : (b.name === 'main' || b.name === 'master') ? ' (default)' : ''}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            ) : (
                              <div className="flex items-center gap-1.5 text-xs font-mono text-slate-300 bg-slate-950/60 px-2 py-1 rounded border border-slate-800">
                                <span className="text-emerald-400">🌿</span>
                                <span className="truncate">{repo.branches[0].name}</span>
                                {repo.branches[0].isCurrent && (
                                  <span className="text-[10px] text-emerald-400 ml-auto font-sans font-bold">
                                    aktif
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Git Commits Timeline */}
                <div className="h-56 border-t border-slate-800/60 flex flex-col bg-[#0a0e17]">
                  <div className="p-2.5 border-b border-slate-800/60 flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      Riwayat Commit
                    </span>
                    <span className="text-[10px] text-emerald-400 font-mono">HEAD</span>
                  </div>
                  <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
                    {commits.length === 0 ? (
                      <div className="text-[11px] text-slate-500 italic p-2">Tidak ada data commit</div>
                    ) : (
                      commits.map((c) => (
                        <div
                          key={c.hash}
                          className="p-1.5 rounded bg-slate-900/60 border border-slate-800/60 text-[11px] hover:border-slate-700"
                        >
                          <div className="flex items-center justify-between gap-1 text-[10px] text-slate-400 mb-0.5">
                            <span className="font-mono text-amber-400">{c.shortHash}</span>
                            <span className="capitalize text-indigo-400">{c.type}</span>
                          </div>
                          <p className="truncate text-slate-300 font-medium">{c.message}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </aside>
            ) : (
              /* Collapsed Slim Sidebar Strip with Animated Hover Arrow & Count */
              <aside
                onClick={() => setIsSidebarOpen(true)}
                className="w-12 border-r border-slate-800/80 bg-[#0c121e]/95 flex flex-col items-center py-3 shrink-0 cursor-pointer group hover:bg-slate-900/80 transition-all select-none relative z-10"
                title="Klik untuk membuka daftar Proyek / Workspace"
              >
                {/* Top Arrow Toggle: Slides right on hover */}
                <div className="w-8 h-8 rounded-lg bg-slate-900/90 border border-slate-800 flex items-center justify-center text-slate-400 group-hover:text-amber-400 group-hover:border-amber-500/50 shadow-sm transition-all mb-2">
                  <ChevronsRight className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-1.5 text-amber-400" />
                </div>

                {/* Workspace Count Badge */}
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-full bg-slate-900 border border-slate-800 text-amber-400 font-bold mb-4 shadow-inner" title={`${workspaces.length} Proyek Terpasang`}>
                  {workspaces.length}
                </span>

                {/* Vertical Text: WORKSPACE */}
                <div className="my-auto flex flex-col items-center">
                  <span className="[writing-mode:vertical-lr] text-[10.5px] uppercase font-black tracking-widest text-slate-400 group-hover:text-amber-300 transition-colors drop-shadow">
                    WORKSPACE
                  </span>
                </div>

                {/* Bottom Folder Icon */}
                <div className="w-7 h-7 rounded-lg bg-slate-900/60 flex items-center justify-center text-slate-500 group-hover:text-amber-400 transition-colors mt-2">
                  <Folder className="w-3.5 h-3.5" />
                </div>
              </aside>
            )}

            {/* Center Column: Pure Terminal Debian Workspace */}
            {isChatOpen ? (
              <section
                style={{ width: `${chatWidthPercent}%` }}
                className="flex flex-col bg-[#0d1424]/50 border-r border-slate-800/80 relative shrink-0 transition-all duration-75"
              >
                {/* Active Workspace Bar */}
                <div className="h-10 border-b border-slate-800/60 px-3 flex items-center justify-between bg-slate-900/30 text-xs text-slate-400">
                  <div className="flex items-center gap-1.5">
                    {/* Toggle Collapse Sidebar Button (<< / >>) */}
                    <button
                      type="button"
                      onClick={() => setIsSidebarOpen(!isSidebarOpen)}
                      className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-amber-400 transition-colors mr-1"
                      title={isSidebarOpen ? "Minimize Proyek (<<)" : "Buka Proyek (>>)"}
                    >
                      {isSidebarOpen ? (
                        <ChevronsLeft className="w-4 h-4 text-slate-400 hover:text-amber-400" />
                      ) : (
                        <ChevronsRight className="w-4 h-4 text-amber-400" />
                      )}
                    </button>
                    <span className="text-slate-500">Workspace:</span>
                    <span className="font-semibold text-slate-200">{selectedWorkspace?.name || '-'}</span>
                    {activeBranch?.name && (
                      <button
                        type="button"
                        onClick={() => {
                          setProjectHubInitialTab('git');
                          setIsProjectHubOpen(true);
                        }}
                        title="Buka Pengaturan Git & GitHub"
                        className="text-[11px] font-mono text-amber-400 px-1.5 py-0.5 rounded bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-amber-500/40 transition-colors cursor-pointer flex items-center gap-1"
                      >
                        <span>🌿</span>
                        <span>{activeBranch.name}</span>
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setChatWidthPercent((prev) => (prev >= 75 ? 45 : 80))}
                      title={chatWidthPercent >= 75 ? "Perkecil Ukuran Terminal ke 45%" : "Perbesar Ukuran Terminal ke 80%"}
                      className="px-2 py-0.5 rounded text-[11px] border border-slate-800 bg-slate-900 hover:border-slate-700 text-slate-400 hover:text-amber-400 flex items-center gap-1 transition-colors cursor-pointer"
                    >
                      {chatWidthPercent >= 75 ? (
                        <>
                          <Minimize2 className="w-3 h-3 text-amber-400" />
                          <span>Perkecil (45%)</span>
                        </>
                      ) : (
                        <>
                          <Maximize2 className="w-3 h-3" />
                          <span>Perbesar (80%)</span>
                        </>
                      )}
                    </button>
                    <button
                      onClick={() => setIsChatOpen(false)}
                      title="Minimize / Sembunyikan Panel Terminal (Preview Layar Penuh)"
                      className="px-2 py-0.5 rounded text-[11px] border border-slate-800 bg-slate-900 hover:border-slate-700 text-slate-400 hover:text-slate-200 flex items-center gap-1 cursor-pointer"
                    >
                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth="2"
                          d="M19 9l-7 7-7-7"
                        />
                      </svg>
                      <span>Sembunyikan</span>
                    </button>
                  </div>
                </div>

                {/* Pure Native Debian Terminal */}
                <UniversalAgentTerminal
                  projectPath={selectedBranchPath || selectedRepo?.defaultPath || ""}
                  projectName={selectedRepo?.name || 'Workspace'}
                  wsConnected={wsConnected}
                />
              </section>
            ) : null}

            {/* Draggable Split Divider Bar */}
            {isChatOpen && (
              <div
                onMouseDown={() => setIsDragging(true)}
                className="hidden md:flex w-1.5 hover:w-2 bg-slate-800/80 hover:bg-amber-500 cursor-col-resize transition-all z-20 items-center justify-center shrink-0 group select-none"
                title="Tarik untuk geser ukuran Chat vs Preview"
              >
                <div className="w-0.5 h-8 bg-slate-600 group-hover:bg-amber-200 rounded-full" />
              </div>
            )}

            {/* Right Column: Live Preview Viewport */}
            <section className="flex-1 flex flex-col bg-[#0a0f19] relative min-w-0 w-full">
              {/* Button restore terminal when minimized */}
              {!isChatOpen && (
                <button
                  onClick={() => setIsChatOpen(true)}
                  title="Buka Kembali Terminal Debian"
                  className="absolute left-3 top-12 z-30 px-3 py-1.5 rounded-lg bg-slate-900/90 border border-slate-700/80 text-amber-400 hover:text-amber-300 shadow-xl flex items-center gap-1.5 text-xs font-semibold backdrop-blur"
                >
                  <span className="text-sm">🐧</span>
                  <span>Buka Terminal Debian</span>
                </button>
              )}

              {/* Viewport Top Toolbar */}
              <div className="h-10 border-b border-slate-800/60 px-3 flex items-center justify-between bg-slate-900/60">
                {/* Left Preview Controls: Project Settings + Device Mode Switcher */}
                <div className="flex items-center gap-2">
                  {/* Tombol Pengaturan Cloud Proyek Ini */}
                  <button
                    onClick={() => setIsProjectHubOpen(true)}
                    title="Pengaturan Cloud Proyek Ini"
                    className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-950/80 hover:bg-slate-800 text-slate-300 hover:text-amber-400 border border-slate-800 hover:border-slate-700 text-xs font-medium transition-all shadow-sm group cursor-pointer"
                  >
                    <Settings className="w-3.5 h-3.5 text-amber-400 transition-transform duration-300 group-hover:rotate-45" />
                    <span className="text-[11px] font-semibold text-slate-200 group-hover:text-amber-400">Lainnya</span>
                  </button>

                  <div className="h-4 w-px bg-slate-800/80" />

                  {/* Device Mode Switcher (Minimalist icons ala Lovable) */}
                  <div className="flex items-center gap-0.5 bg-slate-950/80 p-0.5 rounded-md border border-slate-800">
                    <button
                      onClick={() => setViewportMode('desktop')}
                      className={`p-1.5 rounded transition-all cursor-pointer ${
                        viewportMode === 'desktop'
                          ? 'bg-amber-500 text-slate-950 shadow-sm font-bold'
                          : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
                      }`}
                      title="Desktop / Monitor"
                      aria-label="Desktop View"
                    >
                      <Monitor className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => setViewportMode('tablet')}
                      className={`p-1.5 rounded transition-all cursor-pointer ${
                        viewportMode === 'tablet'
                          ? 'bg-amber-500 text-slate-950 shadow-sm font-bold'
                          : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
                      }`}
                      title="Tablet (768px)"
                      aria-label="Tablet View"
                    >
                      <Tablet className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => setViewportMode('mobile')}
                      className={`p-1.5 rounded transition-all cursor-pointer ${
                        viewportMode === 'mobile'
                          ? 'bg-amber-500 text-slate-950 shadow-sm font-bold'
                          : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
                      }`}
                      title="Mobile / HP (375px)"
                      aria-label="Mobile View"
                    >
                      <Smartphone className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Live Preview On/Off & Pause Toggle Button */}
                <button
                  type="button"
                  onClick={() => setIsPreviewPaused((prev) => !prev)}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-medium border transition-all cursor-pointer ${
                    !isPreviewPaused
                      ? 'bg-emerald-950/40 border-emerald-700/60 text-emerald-300 hover:bg-rose-950/40 hover:border-rose-700/60 hover:text-rose-300'
                      : 'bg-rose-950/40 border-rose-700/60 text-rose-300 hover:bg-emerald-950/40 hover:border-emerald-700/60 hover:text-emerald-300'
                  }`}
                  title={
                    !isPreviewPaused
                      ? 'Preview Aktif — Klik untuk mematikan / jeda live preview (hemat RAM & CPU)'
                      : 'Preview Mati — Klik untuk menyalakan kembali live preview'
                  }
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      !isPreviewPaused ? 'bg-emerald-400 animate-pulse' : 'bg-rose-500'
                    }`}
                  />
                  {!isPreviewPaused ? (
                    <>
                      <Pause className="w-3 h-3 text-emerald-400" />
                      <span>Preview Aktif</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3 h-3 text-rose-400 fill-current" />
                      <span>Preview Mati</span>
                    </>
                  )}
                </button>

                {/* Manual Port / URL Input Form */}
                <div className="flex items-center gap-1.5 bg-slate-950 text-[11px] font-mono border border-slate-800 rounded px-2.5 py-1 shadow-inner focus-within:border-amber-500/80 transition-colors shrink-0">
                  <span className="text-[10px] text-slate-500 font-semibold select-none">PORT:</span>
                  <input
                    type="text"
                    value={manualPortInput}
                    onChange={(e) => setManualPortInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        applyManualPortOrUrl(manualPortInput);
                      }
                    }}
                    placeholder={previewContext?.port ? String(previewContext.port) : '8082'}
                    className="w-14 bg-transparent text-amber-300 placeholder-slate-600 focus:outline-none"
                    title="Ketik nomor port (mis. 8082) atau URL, tekan Enter untuk terapkan"
                  />
                  <button
                    type="button"
                    onClick={() => applyManualPortOrUrl(manualPortInput)}
                    className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-500/20 text-amber-300 hover:bg-amber-500 hover:text-slate-950 transition-colors cursor-pointer"
                    title="Terapkan Port / URL Manual"
                  >
                    Go
                  </button>
                  {Boolean(
                    (selectedBranchPath && localStorage.getItem(`artastudio_preview_port_${selectedBranchPath}`)) ||
                      (selectedRepo?.defaultPath && localStorage.getItem(`artastudio_preview_port_${selectedRepo.defaultPath}`))
                  ) && (
                    <button
                      type="button"
                      onClick={resetToAutoPort}
                      className="text-[10px] text-slate-500 hover:text-amber-400 transition-colors ml-0.5 cursor-pointer"
                      title="Reset ke auto-detect port dinamis"
                    >
                      ↺
                    </button>
                  )}
                </div>

                {/* Route Navigator Dropdown */}
                <div className="flex items-center gap-2 flex-1 max-w-sm mx-3 relative">
                  <div className="relative w-full">
                    <button
                      onClick={() => setIsRouteDropdownOpen(!isRouteDropdownOpen)}
                      className="w-full bg-slate-950 text-[11px] font-mono text-slate-200 border border-slate-800 rounded px-2.5 py-1 focus:outline-none hover:border-slate-700 flex items-center justify-between transition-colors shadow-inner"
                    >
                      <div className="flex items-center gap-1.5 truncate">
                        <span className="text-amber-400 font-bold">📄</span>
                        <span className="truncate">
                          {currentProjectRoutes.find((r) => r.path === selectedRoutePath)?.label || selectedRoutePath}
                        </span>
                        <span className="text-slate-500 text-[10px]">({selectedRoutePath})</span>
                      </div>
                      <span className="text-[10px] text-slate-400">▾</span>
                    </button>

                    {isRouteDropdownOpen && (
                      <div className="absolute left-0 top-8 z-40 w-64 bg-[#0a0f19] border border-slate-800 rounded-lg shadow-2xl p-1 max-h-72 overflow-y-auto space-y-0.5 animate-in fade-in">
                        {currentProjectRoutes.map((r) => (
                          <button
                            key={r.path}
                            onClick={() => {
                              setSelectedRoutePath(r.path);
                              setIsRouteDropdownOpen(false);
                              setIsPreviewPaused(false);
                              const base = previewUrl.split('/')[0] + '//' + previewUrl.split('/')[2];
                              const target = `${base}${r.path}`;
                              setPreviewUrl(target);
                              const iframe = document.getElementById('preview-iframe') as HTMLIFrameElement;
                              if (iframe) iframe.src = target;
                            }}
                            className={`w-full text-left px-2.5 py-1.5 rounded text-xs flex items-center justify-between transition-colors ${
                              selectedRoutePath === r.path
                                ? 'bg-amber-500/15 text-amber-300 font-semibold border border-amber-500/30'
                                : 'text-slate-300 hover:bg-slate-900 hover:text-white'
                            }`}
                          >
                            <span>{r.label}</span>
                            <code className="text-[10px] font-mono text-slate-500">{r.path}</code>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <button
                    onClick={() => {
                      setIsPreviewPaused(false);
                      const iframe = document.getElementById('preview-iframe') as HTMLIFrameElement;
                      if (iframe) iframe.src = previewUrl;
                    }}
                    className="text-xs text-slate-400 hover:text-white p-1 rounded hover:bg-slate-800"
                    title="Muat Ulang Halaman"
                  >
                    ↻
                  </button>
                </div>

                {/* External Link */}
                <a
                  href={previewUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[10px] font-mono text-slate-400 hover:text-amber-400 transition-colors"
                >
                  Buka Tab ↗
                </a>
              </div>

              {/* Iframe Viewport Container */}
              <div className="flex-1 overflow-auto flex items-center justify-center p-4 bg-[#070b12]">
                <div
                  className={`h-full relative transition-all duration-300 rounded-lg overflow-hidden border border-slate-800 shadow-2xl ${
                    viewportMode === 'desktop'
                      ? 'w-full'
                      : viewportMode === 'tablet'
                      ? 'w-[768px]'
                      : 'w-[375px]'
                  }`}
                >
                  {isPreviewPaused ? (
                    <div className="w-full h-full flex flex-col items-center justify-center p-8 bg-[#080d18] text-center select-none">
                      <div className="w-16 h-16 rounded-2xl bg-slate-900/90 border border-slate-800 flex items-center justify-center text-rose-400 shadow-2xl mb-4 relative">
                        <Pause className="w-8 h-8" />
                        <span className="absolute -top-1 -right-1 w-3.5 h-3.5 bg-rose-500 rounded-full border-2 border-[#080d18]" />
                      </div>
                      <h3 className="text-lg font-bold text-white mb-1.5">Live Preview Dimatikan</h3>
                      <p className="text-xs text-slate-400 max-w-md mb-6 leading-relaxed">
                        Hemat memori & CPU. Iframe dinonaktifkan untuk menghentikan re-rendering latar belakang, meringankan beban sistem, dan menghilangkan distraksi.
                      </p>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => setIsPreviewPaused(false)}
                          className="py-2.5 px-5 rounded-lg text-xs bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-bold flex items-center gap-2 shadow-lg shadow-emerald-500/25 active:scale-95 transition-all cursor-pointer"
                        >
                          <Play className="w-4 h-4 fill-current" />
                          <span>Nyalakan Preview</span>
                        </button>
                        {devStatus?.status === 'running' && (
                          <button
                            type="button"
                            onClick={handleStopDevServer}
                            disabled={isStoppingDev}
                            className="py-2.5 px-4 rounded-lg text-xs bg-rose-950/40 hover:bg-rose-900/50 border border-rose-700/60 text-rose-300 flex items-center gap-2 active:scale-95 transition-all cursor-pointer disabled:opacity-50"
                            title="Hentikan proses dev server proyek aktif"
                          >
                            <Square className="w-3.5 h-3.5 fill-current" />
                            <span>{isStoppingDev ? 'Menghentikan Server...' : 'Stop Dev Server'}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ) : (
                    <>
                      <iframe
                        id="preview-iframe"
                        src={previewUrl}
                        title="ArtaStudio Live Preview"
                        className="w-full h-full border-0 bg-white"
                        sandbox="allow-same-origin allow-scripts allow-forms allow-popups"
                      />
                      {/* Pengganti halaman error browser saat server preview mati */}
                      <PreviewOfflineOverlay
                        state={previewServerState}
                        context={previewContext}
                        previewUrl={previewUrl}
                        onStartServer={handleStartServerFromPreview}
                        onRetry={handleRetryPreview}
                      />
                    </>
                  )}
                </div>
              </div>

              {/* Terminal / Process Logs Drawer */}
              {showLogs && (
                <div className="h-44 border-t border-slate-800 bg-[#060a10] flex flex-col font-mono text-[10px]">
                  <div className="p-1.5 border-b border-slate-800 flex items-center justify-between text-slate-400 px-3">
                    <span className="font-bold">Streaming Terminal / Server Logs</span>
                    <button onClick={() => setLogs([])} className="hover:text-white">
                      Bersihkan
                    </button>
                  </div>
                  <div className="flex-1 overflow-y-auto p-2 text-slate-300 space-y-0.5">
                    {logs.length === 0 ? (
                      <div className="text-slate-600 italic">Menunggu log dari server...</div>
                    ) : (
                      logs.map((l, i) => <div key={i}>{l}</div>)
                    )}
                  </div>
                </div>
              )}
            </section>
          </div>
        </>
      )}

      {/* ========================================================
          SHARED MODALS (DESKTOP & MOBILE)
          ======================================================== */}
      {/* AI Provider Settings Modal */}
      <AIProviderSettingsModal
        isOpen={isAISettingsOpen}
        onClose={() => setIsAISettingsOpen(false)}
      />

      {/* Security Pre-Flight Audit Modal */}
      <SecurityCheckModal
        isOpen={isSecurityModalOpen}
        onClose={() => setIsSecurityModalOpen(false)}
        report={securityReport}
        isLoading={isLoadingSecurity}
        onRefresh={handleOpenSecurityAudit}
        onConfirmDeploy={async () => {
          setIsSecurityModalOpen(false);
          await handleTriggerDeploy();
        }}
        isDeploying={isDeploying}
        onSendToChat={(promptText: string) => {
          // Kirim langsung ke terminal yang sedang aktif (OpenCode / Agy / CommandCode)
          setIsChatOpen(true);
          window.dispatchEvent(
            new CustomEvent('artastudio:terminal:input', {
              detail: { text: promptText },
            })
          );
        }}
      />

      {/* Add Project Modal */}
      <AddProjectModal
        isOpen={isAddProjectOpen}
        onClose={() => setIsAddProjectOpen(false)}
        onProjectAdded={() => fetchWorkspaces()}
      />

      {/* Studio Project Hub Modal */}
      <StudioProjectHubModal
        isOpen={isProjectHubOpen}
        onClose={() => setIsProjectHubOpen(false)}
        selectedRepo={selectedRepo}
        activeBranchPath={selectedBranchPath || selectedRepo?.defaultPath}
        securityReport={securityReport}
        onOpenSecurityAudit={handleOpenSecurityAudit}
        logs={logs}
        initialTab={projectHubInitialTab}
        onOpenIndexedDbTest={() => setIsIndexedDbTestOpen(true)}
      />

      {/* Tes Persistensi IndexedDB Modal */}
      <IndexedDbPersistenceTestModal
        isOpen={isIndexedDbTestOpen}
        onClose={() => setIsIndexedDbTestOpen(false)}
      />

      {/* Commit Diff Modal */}
      <CommitDiffModal
        isOpen={isCommitDiffOpen}
        commit={selectedCommitDiff}
        onClose={() => setIsCommitDiffOpen(false)}
        onPreviewCommit={() => {
          setIsCommitDiffOpen(false);
          setMobileView('preview');
        }}
      />
      {/* Floating Toast Notifikasi Pojok Kiri Bawah (1:1 Standar Lovable) */}
      {gitToast && (
        <div className="fixed bottom-5 left-5 z-50 flex items-center gap-3 bg-slate-900/95 border border-amber-500/40 text-slate-100 shadow-2xl shadow-amber-500/10 rounded-xl p-3.5 backdrop-blur-md max-w-sm sm:max-w-md animate-in fade-in slide-in-from-bottom-4 duration-300">
          <div className="w-8 h-8 rounded-lg bg-amber-500/20 border border-amber-500/50 flex items-center justify-center text-amber-400 shrink-0 shadow-[0_0_12px_rgba(245,158,11,0.3)]">
            <GitCommit className="w-4 h-4" />
          </div>
          <div className="flex-1 min-w-0 pr-1">
            <div className="flex items-center gap-2 mb-0.5">
              <span className="text-[11px] font-bold text-amber-400 uppercase tracking-wide">
                Commit Baru Terdeteksi
              </span>
              <span className="font-mono text-[10px] bg-slate-800 text-amber-300 px-1.5 py-0.2 rounded border border-slate-700">
                {gitToast.shortHash}
              </span>
            </div>
            <p className="text-xs text-slate-200 truncate font-medium">
              {gitToast.message}
            </p>
            {gitToast.author && (
              <span className="text-[10px] text-slate-400">
                oleh {gitToast.author}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {gitToast.commit && (
              <button
                type="button"
                onClick={() => {
                  setSelectedCommitDiff(gitToast.commit!);
                  setIsCommitDiffOpen(true);
                  setGitToast(null);
                }}
                className="px-2.5 py-1 text-[11px] font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-md transition-all shadow-sm cursor-pointer"
              >
                Detail
              </button>
            )}
            <button
              type="button"
              onClick={() => setGitToast(null)}
              className="text-slate-400 hover:text-white p-1 rounded-md hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Floating In-App Live Update Notifier & 1-Click Auto-Updater (Pojok Kanan Atas) */}
      <UpdateNotificationToast
        updateInfo={
          appUpdateInfo?.hasUpdate &&
          (appUpdateInfo.remoteHash || appUpdateInfo.latestCommit?.hash || 'update') !== dismissedUpdateHash
            ? appUpdateInfo
            : null
        }
        onDismiss={() =>
          setDismissedUpdateHash(
            appUpdateInfo?.remoteHash || appUpdateInfo?.latestCommit?.hash || 'update'
          )
        }
        onUpdateApplied={() => setDismissedUpdateHash(null)}
      />

      {/* Floating Window Toast Notification */}
      {windowToast && (
        <div className="fixed top-16 left-6 z-50 flex items-center gap-2 bg-[#0f172a]/95 border border-amber-500/50 text-slate-100 shadow-2xl rounded-xl px-3.5 py-2.5 backdrop-blur-md animate-in fade-in slide-in-from-top-2 duration-200">
          <div className="w-5 h-5 rounded-md bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
            <Check className="w-3.5 h-3.5" />
          </div>
          <span className="text-xs font-semibold text-slate-200">{windowToast}</span>
        </div>
      )}
    </div>
  );
}
