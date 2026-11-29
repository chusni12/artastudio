import React, { useEffect, useState, useCallback } from 'react';
import { Download, X, Loader2, Sparkles } from 'lucide-react';

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: 'accepted' | 'dismissed';
    platform: string;
  }>;
  prompt(): Promise<void>;
}

export interface UsePWAInstallReturn {
  deferredPrompt: BeforeInstallPromptEvent | null;
  isInstallable: boolean;
  isInstalled: boolean;
  isDismissed: boolean;
  promptToInstall: () => Promise<boolean>;
  dismissPrompt: () => void;
  resetDismissal: () => void;
}

const STORAGE_KEY_INSTALLED = 'artastudio_pwa_installed';
const STORAGE_KEY_DISMISSED = 'artastudio_pwa_dismissed';

/**
 * Custom hook to handle PWA installation lifecycle and events.
 */
export function usePWAInstall(): UsePWAInstallReturn {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstallable, setIsInstallable] = useState<boolean>(false);
  const [isInstalled, setIsInstalled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      const isStandalone =
        window.matchMedia('(display-mode: standalone)').matches ||
        (window.navigator as unknown as { standalone?: boolean }).standalone === true ||
        localStorage.getItem(STORAGE_KEY_INSTALLED) === 'true';
      return Boolean(isStandalone);
    } catch {
      return false;
    }
  });

  const [isDismissed, setIsDismissed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return localStorage.getItem(STORAGE_KEY_DISMISSED) === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;

    // Detect if display mode changes to standalone at runtime
    const mediaQuery = window.matchMedia('(display-mode: standalone)');
    const handleDisplayModeChange = (e: MediaQueryListEvent) => {
      if (e.matches) {
        setIsInstalled(true);
        setIsInstallable(false);
        try {
          localStorage.setItem(STORAGE_KEY_INSTALLED, 'true');
        } catch {
          // Ignore storage errors
        }
      }
    };

    if (mediaQuery.addEventListener) {
      mediaQuery.addEventListener('change', handleDisplayModeChange);
    }

    // Intercept beforeinstallprompt browser event
    const handleBeforeInstallPrompt = (e: Event) => {
      // Prevent browser's mini-infobar default banner
      e.preventDefault();
      const promptEvent = e as BeforeInstallPromptEvent;
      setDeferredPrompt(promptEvent);
      setIsInstallable(true);
    };

    // Listen to appinstalled event when user completes installation
    const handleAppInstalled = () => {
      setDeferredPrompt(null);
      setIsInstallable(false);
      setIsInstalled(true);
      try {
        localStorage.setItem(STORAGE_KEY_INSTALLED, 'true');
        localStorage.removeItem(STORAGE_KEY_DISMISSED);
      } catch (err) {
        console.warn('Unable to persist PWA installed status:', err);
      }
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      if (mediaQuery.removeEventListener) {
        mediaQuery.removeEventListener('change', handleDisplayModeChange);
      }
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const promptToInstall = useCallback(async (): Promise<boolean> => {
    if (!deferredPrompt) {
      return false;
    }

    try {
      await deferredPrompt.prompt();
      const choiceResult = await deferredPrompt.userChoice;

      if (choiceResult.outcome === 'accepted') {
        setIsInstalled(true);
        setIsInstallable(false);
        try {
          localStorage.setItem(STORAGE_KEY_INSTALLED, 'true');
        } catch {
          // Ignore storage errors
        }
        setDeferredPrompt(null);
        return true;
      }
      return false;
    } catch (err) {
      console.error('Error triggering PWA installation prompt:', err);
      return false;
    }
  }, [deferredPrompt]);

  const dismissPrompt = useCallback(() => {
    setIsDismissed(true);
    try {
      localStorage.setItem(STORAGE_KEY_DISMISSED, 'true');
    } catch {
      // Ignore storage errors
    }
  }, []);

  const resetDismissal = useCallback(() => {
    setIsDismissed(false);
    try {
      localStorage.removeItem(STORAGE_KEY_DISMISSED);
    } catch {
      // Ignore storage errors
    }
  }, []);

  return {
    deferredPrompt,
    isInstallable,
    isInstalled,
    isDismissed,
    promptToInstall,
    dismissPrompt,
    resetDismissal,
  };
}

export interface PWAInstallPromptProps {
  className?: string;
  position?: 'bottom-right' | 'bottom-left' | 'bottom-center' | 'top-right';
  forceVisible?: boolean;
  onInstalled?: () => void;
  onDismissed?: () => void;
}

const POSITION_MAP = {
  'bottom-right': 'bottom-4 right-4 sm:bottom-6 sm:right-6',
  'bottom-left': 'bottom-4 left-4 sm:bottom-6 sm:left-6',
  'bottom-center': 'bottom-4 left-1/2 -translate-x-1/2 sm:bottom-6',
  'top-right': 'top-4 right-4 sm:top-6 sm:right-6',
} as const;

/**
 * Sleek, non-intrusive PWA Install Banner / Button for ArtaStudio.
 * Matches ArtaStudio theme (#0a0f19, amber-500, border-slate-800).
 */
export const PWAInstallPrompt: React.FC<PWAInstallPromptProps> = ({
  className = '',
  position = 'bottom-right',
  forceVisible = false,
  onInstalled,
  onDismissed,
}) => {
  const { isInstallable, isInstalled, isDismissed, promptToInstall, dismissPrompt } =
    usePWAInstall();

  const [isInstalling, setIsInstalling] = useState(false);

  // Hide component if already installed, dismissed by user, or not installable
  if (!forceVisible && (isInstalled || isDismissed || !isInstallable)) {
    return null;
  }

  const handleInstall = async () => {
    setIsInstalling(true);
    try {
      const success = await promptToInstall();
      if (success) {
        onInstalled?.();
      }
    } finally {
      setIsInstalling(false);
    }
  };

  const handleDismiss = () => {
    dismissPrompt();
    onDismissed?.();
  };

  const posClass = POSITION_MAP[position] || POSITION_MAP['bottom-right'];

  return (
    <aside
      aria-label="PWA Installation Prompt"
      className={`fixed ${posClass} z-50 transition-all duration-300 animate-in fade-in slide-in-from-bottom-3 max-w-[calc(100vw-2rem)] ${className}`}
    >
      <div className="flex items-center gap-2.5 sm:gap-3 bg-[#0a0f19]/95 backdrop-blur-md border border-slate-800 hover:border-slate-700 shadow-2xl shadow-black/60 rounded-full px-3 py-1.5 sm:px-4 sm:py-2 text-xs font-sans text-slate-200 transition-colors">
        {/* Amber Icon Badge */}
        <div className="flex items-center justify-center w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-500 shrink-0 shadow-[0_0_12px_rgba(245,158,11,0.15)]">
          <Download className="w-3.5 h-3.5" />
        </div>

        {/* Text Prompt */}
        <div className="flex items-center gap-1.5 whitespace-nowrap select-none">
          <span className="font-medium text-slate-100 tracking-tight">
            Install ArtaStudio App
          </span>
          <span className="text-slate-400 text-[11px] hidden sm:inline">
            (Desktop / Mobile)
          </span>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-1.5 shrink-0 pl-1">
          <button
            type="button"
            onClick={handleInstall}
            disabled={isInstalling}
            className="inline-flex items-center gap-1 px-2.5 py-1 sm:px-3 sm:py-1 bg-amber-500 hover:bg-amber-400 active:bg-amber-600 text-slate-950 font-semibold rounded-full text-[11px] sm:text-xs transition-colors shadow-sm disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer focus:outline-none focus:ring-2 focus:ring-amber-500/50"
          >
            {isInstalling ? (
              <>
                <Loader2 className="w-3 h-3 animate-spin" />
                <span>Installing...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-3 h-3 text-slate-950" />
                <span>Install</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Dismiss install prompt"
            className="p-1 rounded-full text-slate-400 hover:text-slate-200 hover:bg-slate-800/80 transition-colors cursor-pointer focus:outline-none focus:ring-1 focus:ring-slate-700"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </aside>
  );
};

export default PWAInstallPrompt;
