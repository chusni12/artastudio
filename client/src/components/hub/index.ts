import React from 'react';

// Re-export concrete cloud hub tab modules
export * from './HubConnectorsTab';
export * from './HubDatabaseVisualizerTab';
export * from './HubUsersAuthTab';
export * from './HubStorageR2Tab';
export * from './HubEdgeFunctionsTab';
export * from './HubCronJobsTab';
export * from './HubUsageMetricsTab';

// Re-import components for explicit exports, registry, and fallback handling
import { HubConnectorsTab } from './HubConnectorsTab';
import { HubDatabaseVisualizerTab } from './HubDatabaseVisualizerTab';
import { HubUsersAuthTab } from './HubUsersAuthTab';
import { HubStorageR2Tab } from './HubStorageR2Tab';
import { HubEdgeFunctionsTab } from './HubEdgeFunctionsTab';
import { HubCronJobsTab } from './HubCronJobsTab';
import { HubUsageMetricsTab } from './HubUsageMetricsTab';

// Type extraction for components that don't export their props interface directly
export type HubEdgeFunctionsTabProps = React.ComponentProps<typeof HubEdgeFunctionsTab>;

/**
 * Type-safe fallback component placeholder when a cloud hub module is loading or unavailable.
 */
export interface HubModuleFallbackProps {
  moduleName?: string;
  title?: string;
  description?: string;
  className?: string;
}

export const HubModuleFallback: React.FC<HubModuleFallbackProps> = ({
  moduleName = 'Modul Cloud Hub',
  title,
  description,
  className = '',
}) => {
  return React.createElement(
    'div',
    {
      role: 'status',
      'aria-live': 'polite',
      className: `flex flex-col items-center justify-center min-h-[320px] p-8 text-center rounded-xl border border-dashed border-slate-800 bg-slate-900/50 backdrop-blur text-slate-300 ${className}`.trim(),
    },
    React.createElement('div', {
      className: 'w-9 h-9 rounded-full border-2 border-indigo-500/80 border-t-transparent animate-spin mb-3',
    }),
    React.createElement(
      'h3',
      { className: 'text-sm font-semibold text-slate-200' },
      title || `${moduleName} Sedang Disiapkan`
    ),
    React.createElement(
      'p',
      { className: 'text-xs text-slate-400 mt-1 max-w-sm' },
      description || `Komponen ${moduleName} sedang disiapkan atau dalam proses inisialisasi cloud hub.`
    )
  );
};

/**
 * Creates a type-safe fallback component for any module still being created or loaded dynamically.
 */
export function createHubFallback<P extends object = Record<string, unknown>>(
  moduleName: string
): React.FC<P> {
  const FallbackComponent: React.FC<P> = (props) => {
    const classProp = 'className' in props && typeof (props as { className?: unknown }).className === 'string'
      ? (props as { className: string }).className
      : undefined;

    return React.createElement(HubModuleFallback, {
      moduleName,
      ...(classProp ? { className: classProp } : {}),
    });
  };

  FallbackComponent.displayName = `HubFallback(${moduleName})`;
  return FallbackComponent;
}

/**
 * Type-safe cloud hub tab registry mapping
 */
export const HUB_MODULES = {
  Connectors: HubConnectorsTab,
  DatabaseVisualizer: HubDatabaseVisualizerTab,
  UsersAuth: HubUsersAuthTab,
  StorageR2: HubStorageR2Tab,
  EdgeFunctions: HubEdgeFunctionsTab,
  CronJobs: HubCronJobsTab,
  UsageMetrics: HubUsageMetricsTab,
} as const;

export type HubModuleKey = keyof typeof HUB_MODULES;

export default {
  HubConnectorsTab,
  HubDatabaseVisualizerTab,
  HubUsersAuthTab,
  HubStorageR2Tab,
  HubEdgeFunctionsTab,
  HubCronJobsTab,
  HubUsageMetricsTab,
  HubModuleFallback,
  createHubFallback,
  HUB_MODULES,
};
