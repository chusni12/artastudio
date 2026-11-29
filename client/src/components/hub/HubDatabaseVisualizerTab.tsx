import React, { useState, useMemo } from 'react';
import {
  Database,
  Table as TableIcon,
  Search,
  Plus,
  Download,
  RefreshCw,
  Code,
  Copy,
  Check,
  Trash2,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  ChevronsUpDown,
  Eye,
  X,
  Server,
  FileSpreadsheet,
  FileJson,
  Key,
  Hash,
  Calendar,
  ToggleLeft,
  Type,
  Sparkles,
  Info,
} from 'lucide-react';

export type ColumnType = 'UUID' | 'TEXT' | 'INTEGER' | 'TIMESTAMP' | 'BOOLEAN' | 'JSON' | 'REAL';

export interface ColumnDefinition {
  name: string;
  type: ColumnType;
  isPrimary?: boolean;
  isNullable?: boolean;
  defaultValue?: string;
  description?: string;
}

export interface TableSchema {
  id: string;
  name: string;
  engine: 'SQLite' | 'Cloudflare D1' | 'Supabase PostgreSQL';
  description: string;
  columns: ColumnDefinition[];
  ddl: string;
}

export interface TableRow {
  [key: string]: any;
}

// Initial Sample Schemas and Data
const DEFAULT_TABLES: TableSchema[] = [
  {
    id: 'users',
    name: 'users',
    engine: 'Supabase PostgreSQL',
    description: 'System registered user accounts & authentication records',
    columns: [
      { name: 'id', type: 'UUID', isPrimary: true, isNullable: false, description: 'Unique identifier' },
      { name: 'username', type: 'TEXT', isNullable: false, description: 'User handle' },
      { name: 'email', type: 'TEXT', isNullable: false, description: 'Primary contact email' },
      { name: 'role', type: 'TEXT', defaultValue: "'member'", description: 'Role permission level' },
      { name: 'is_active', type: 'BOOLEAN', defaultValue: 'true', description: 'Active account status' },
      { name: 'created_at', type: 'TIMESTAMP', defaultValue: 'CURRENT_TIMESTAMP', description: 'Registration date' },
    ],
    ddl: `CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'editor', 'member', 'guest')),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Row Level Security (RLS)
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public profiles are viewable by everyone" ON users FOR SELECT USING (true);`,
  },
  {
    id: 'profiles',
    name: 'profiles',
    engine: 'Supabase PostgreSQL',
    description: 'Extended public profile details linked to auth users',
    columns: [
      { name: 'id', type: 'UUID', isPrimary: true, isNullable: false },
      { name: 'user_id', type: 'UUID', isNullable: false },
      { name: 'display_name', type: 'TEXT', isNullable: false },
      { name: 'bio', type: 'TEXT', isNullable: true },
      { name: 'avatar_url', type: 'TEXT', isNullable: true },
      { name: 'reputation', type: 'INTEGER', defaultValue: '0' },
      { name: 'updated_at', type: 'TIMESTAMP', defaultValue: 'CURRENT_TIMESTAMP' },
    ],
    ddl: `CREATE TABLE profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL,
  bio TEXT,
  avatar_url TEXT,
  reputation INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);`,
  },
  {
    id: 'posts',
    name: 'posts',
    engine: 'Cloudflare D1',
    description: 'Published web articles, studio blog entries and documents',
    columns: [
      { name: 'id', type: 'UUID', isPrimary: true, isNullable: false },
      { name: 'author_id', type: 'UUID', isNullable: false },
      { name: 'title', type: 'TEXT', isNullable: false },
      { name: 'slug', type: 'TEXT', isNullable: false },
      { name: 'views', type: 'INTEGER', defaultValue: '0' },
      { name: 'published', type: 'BOOLEAN', defaultValue: 'false' },
      { name: 'created_at', type: 'TIMESTAMP', defaultValue: 'CURRENT_TIMESTAMP' },
    ],
    ddl: `CREATE TABLE posts (
  id TEXT PRIMARY KEY,
  author_id TEXT NOT NULL,
  title TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  views INTEGER NOT NULL DEFAULT 0,
  published INTEGER NOT NULL DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX idx_posts_slug ON posts(slug);`,
  },
  {
    id: 'comments',
    name: 'comments',
    engine: 'Cloudflare D1',
    description: 'Reader discussions and feedback comments',
    columns: [
      { name: 'id', type: 'UUID', isPrimary: true, isNullable: false },
      { name: 'post_id', type: 'UUID', isNullable: false },
      { name: 'author_name', type: 'TEXT', isNullable: false },
      { name: 'content', type: 'TEXT', isNullable: false },
      { name: 'is_flagged', type: 'BOOLEAN', defaultValue: 'false' },
      { name: 'created_at', type: 'TIMESTAMP', defaultValue: 'CURRENT_TIMESTAMP' },
    ],
    ddl: `CREATE TABLE comments (
  id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL,
  author_name TEXT NOT NULL,
  content TEXT NOT NULL,
  is_flagged INTEGER NOT NULL DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now'))
);`,
  },
  {
    id: 'orders',
    name: 'orders',
    engine: 'SQLite',
    description: 'E-commerce transactions, subscriptions & payment audit logs',
    columns: [
      { name: 'id', type: 'UUID', isPrimary: true, isNullable: false },
      { name: 'customer_email', type: 'TEXT', isNullable: false },
      { name: 'amount_cents', type: 'INTEGER', isNullable: false },
      { name: 'currency', type: 'TEXT', defaultValue: "'IDR'" },
      { name: 'status', type: 'TEXT', defaultValue: "'pending'" },
      { name: 'is_paid', type: 'BOOLEAN', defaultValue: 'false' },
      { name: 'created_at', type: 'TIMESTAMP', defaultValue: 'CURRENT_TIMESTAMP' },
    ],
    ddl: `CREATE TABLE orders (
  id TEXT PRIMARY KEY,
  customer_email TEXT NOT NULL,
  amount_cents INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'IDR',
  status TEXT NOT NULL DEFAULT 'pending',
  is_paid BOOLEAN NOT NULL DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_orders_status ON orders(status);`,
  },
];

const DEFAULT_ROWS: Record<string, TableRow[]> = {
  users: [
    {
      id: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
      username: 'artamaster',
      email: 'dev@artaloka.com',
      role: 'admin',
      is_active: true,
      created_at: '2025-01-15T08:30:00Z',
    },
    {
      id: 'b1ffcd88-8b1a-4dc7-aa5c-5aa8ac270b22',
      username: 'cyber_sage',
      email: 'sage@cyberedge.io',
      role: 'editor',
      is_active: true,
      created_at: '2025-02-01T14:15:22Z',
    },
    {
      id: 'c2eedf77-7a2b-4cb6-994b-4bb7bd160c33',
      username: 'neo_wanderer',
      email: 'neo@matrix.lan',
      role: 'member',
      is_active: true,
      created_at: '2025-02-14T09:45:10Z',
    },
    {
      id: 'd3ddce66-6f3c-4ba5-883a-3aa6ac050d44',
      username: 'pixel_rogue',
      email: 'rogue@pixelsmith.net',
      role: 'member',
      is_active: false,
      created_at: '2025-02-18T19:20:00Z',
    },
    {
      id: 'e4ccbd55-5e4d-4a94-7729-2bb5ab940e55',
      username: 'synth_coder',
      email: 'synth@neonvalley.dev',
      role: 'guest',
      is_active: true,
      created_at: '2025-03-01T11:05:43Z',
    },
    {
      id: 'f5bbac44-4d5e-4983-6618-1aa4aa830f66',
      username: 'quantum_fox',
      email: 'fox@quantumbyte.org',
      role: 'editor',
      is_active: true,
      created_at: '2025-03-05T16:40:12Z',
    },
  ],
  profiles: [
    {
      id: '99eebc00-9c0b-4ef8-bb6d-000000000001',
      user_id: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
      display_name: 'Arta Lead Architect',
      bio: 'Fullstack Studio Engineer specializing in edge computing & cyber UI.',
      avatar_url: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100',
      reputation: 4920,
      updated_at: '2025-03-08T12:00:00Z',
    },
    {
      id: '99eebc00-9c0b-4ef8-bb6d-000000000002',
      user_id: 'b1ffcd88-8b1a-4dc7-aa5c-5aa8ac270b22',
      display_name: 'Cyber Sage',
      bio: 'Security researcher and high-performance WebAssembly developer.',
      avatar_url: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=100',
      reputation: 2150,
      updated_at: '2025-03-02T10:14:00Z',
    },
    {
      id: '99eebc00-9c0b-4ef8-bb6d-000000000003',
      user_id: 'c2eedf77-7a2b-4cb6-994b-4bb7bd160c33',
      display_name: 'Neo Wanderer',
      bio: 'Exploring digital frontier landscapes, generative canvas, and D1 sync.',
      avatar_url: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=100',
      reputation: 840,
      updated_at: '2025-02-28T18:30:00Z',
    },
  ],
  posts: [
    {
      id: 'p-1001-cf88-bb6d-01',
      author_id: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
      title: 'Architecting Offline-First Studio with IndexedDB & Cloudflare D1',
      slug: 'architecting-offline-first-studio-d1',
      views: 3410,
      published: true,
      created_at: '2025-02-20T10:00:00Z',
    },
    {
      id: 'p-1002-cf88-bb6d-02',
      author_id: 'b1ffcd88-8b1a-4dc7-aa5c-5aa8ac270b22',
      title: 'Securing Supabase Row Level Security Against Token Substitution',
      slug: 'securing-supabase-rls-token-substitution',
      views: 2890,
      published: true,
      created_at: '2025-02-24T14:30:00Z',
    },
    {
      id: 'p-1003-cf88-bb6d-03',
      author_id: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
      title: 'Next-Gen Web Audio and Canvas Rendering Pipelines',
      slug: 'next-gen-web-audio-canvas-pipelines',
      views: 1205,
      published: false,
      created_at: '2025-03-01T08:15:00Z',
    },
  ],
  comments: [
    {
      id: 'c-9001-df77-01',
      post_id: 'p-1001-cf88-bb6d-01',
      author_name: 'Cyber_Dev99',
      content: 'The D1 migration latency metrics are astonishingly fast!',
      is_flagged: false,
      created_at: '2025-02-21T09:12:00Z',
    },
    {
      id: 'c-9002-df77-02',
      post_id: 'p-1002-cf88-bb6d-02',
      author_name: 'HexHunter',
      content: 'Make sure to validate auth.jwt()->>role strictly in your postgres function.',
      is_flagged: false,
      created_at: '2025-02-25T11:45:00Z',
    },
  ],
  orders: [
    {
      id: 'ord-8812-9901',
      customer_email: 'buyer.one@example.com',
      amount_cents: 25000000,
      currency: 'IDR',
      status: 'settlement',
      is_paid: true,
      created_at: '2025-03-01T15:20:00Z',
    },
    {
      id: 'ord-8812-9902',
      customer_email: 'client.alpha@techcorp.id',
      amount_cents: 75000000,
      currency: 'IDR',
      status: 'settlement',
      is_paid: true,
      created_at: '2025-03-03T11:10:00Z',
    },
    {
      id: 'ord-8812-9903',
      customer_email: 'studio.user@creator.io',
      amount_cents: 15000000,
      currency: 'IDR',
      status: 'pending',
      is_paid: false,
      created_at: '2025-03-06T18:45:00Z',
    },
  ],
};

export interface HubDatabaseVisualizerTabProps {
  projectName?: string;
  className?: string;
}

export const HubDatabaseVisualizerTab: React.FC<HubDatabaseVisualizerTabProps> = ({
  projectName = 'ArtaStudio',
  className = '',
}) => {
  // Database Tables State
  const [tables] = useState<TableSchema[]>(DEFAULT_TABLES);
  const [selectedTableId, setSelectedTableId] = useState<string>('users');
  const [tableData, setTableData] = useState<Record<string, TableRow[]>>(DEFAULT_ROWS);

  // Filter & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [activeEngineFilter, setActiveEngineFilter] = useState<string>('ALL');

  // Sorting
  const [sortColumn, setSortColumn] = useState<string | null>(null);
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Modals & Popups
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isSchemaModalOpen, setIsSchemaModalOpen] = useState(false);
  const [selectedRowDetail, setSelectedRowDetail] = useState<TableRow | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // New Row Form State
  const [newRowData, setNewRowData] = useState<Record<string, any>>({});

  const currentTable = useMemo(() => {
    return tables.find((t) => t.id === selectedTableId) || tables[0];
  }, [tables, selectedTableId]);

  const rawRows = useMemo(() => {
    return tableData[selectedTableId] || [];
  }, [tableData, selectedTableId]);

  // Trigger Toast Notification
  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 2500);
  };

  // Copy to clipboard helper
  const handleCopy = (text: string, identifier: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(identifier);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  // Engine filter helper
  const filteredTables = useMemo(() => {
    return tables.filter((t) => {
      if (activeEngineFilter === 'ALL') return true;
      return t.engine.toLowerCase().includes(activeEngineFilter.toLowerCase());
    });
  }, [tables, activeEngineFilter]);

  // Search and Sort Filtering
  const processedRows = useMemo(() => {
    let rows = [...rawRows];

    // Search filter across all stringified fields
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      rows = rows.filter((row) =>
        Object.values(row).some((val) => {
          if (val === null || val === undefined) return false;
          return String(val).toLowerCase().includes(q);
        })
      );
    }

    // Sort
    if (sortColumn) {
      rows.sort((a, b) => {
        const valA = a[sortColumn];
        const valB = b[sortColumn];

        if (valA === valB) return 0;
        if (valA === null || valA === undefined) return 1;
        if (valB === null || valB === undefined) return -1;

        if (typeof valA === 'number' && typeof valB === 'number') {
          return sortDirection === 'asc' ? valA - valB : valB - valA;
        }

        if (typeof valA === 'boolean' && typeof valB === 'boolean') {
          return sortDirection === 'asc' ? (valA === valB ? 0 : valA ? -1 : 1) : valA === valB ? 0 : valA ? 1 : -1;
        }

        const strA = String(valA).toLowerCase();
        const strB = String(valB).toLowerCase();
        return sortDirection === 'asc' ? strA.localeCompare(strB) : strB.localeCompare(strA);
      });
    }

    return rows;
  }, [rawRows, searchQuery, sortColumn, sortDirection]);

  // Paginated Rows
  const totalRows = processedRows.length;
  const totalPages = Math.max(1, Math.ceil(totalRows / pageSize));
  const paginatedRows = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return processedRows.slice(start, start + pageSize);
  }, [processedRows, currentPage, pageSize]);

  // Sort Toggle
  const handleSortToggle = (colName: string) => {
    if (sortColumn === colName) {
      if (sortDirection === 'asc') {
        setSortDirection('desc');
      } else {
        setSortColumn(null);
        setSortDirection('asc');
      }
    } else {
      setSortColumn(colName);
      setSortDirection('asc');
    }
  };

  // Refresh Schema & Data
  const handleRefresh = () => {
    setIsRefreshing(true);
    setTimeout(() => {
      setIsRefreshing(false);
      showToast('Schema & tabel berhasil disegarkan.');
    }, 600);
  };

  // Export to CSV
  const handleExportCSV = () => {
    if (!rawRows.length) {
      showToast('Tidak ada data untuk diekspor');
      return;
    }
    const headers = currentTable.columns.map((c) => c.name);
    const csvContent = [
      headers.join(','),
      ...rawRows.map((row) =>
        headers
          .map((h) => {
            const val = row[h];
            if (val === null || val === undefined) return '';
            const str = String(val).replace(/"/g, '""');
            return `"${str}"`;
          })
          .join(',')
      ),
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `${projectName}_${currentTable.name}_export.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast(`Ekspor CSV berhasil (${rawRows.length} baris)`);
  };

  // Export to JSON
  const handleExportJSON = () => {
    if (!rawRows.length) {
      showToast('Tidak ada data untuk diekspor');
      return;
    }
    const jsonStr = JSON.stringify(rawRows, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `${projectName}_${currentTable.name}_export.json`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast(`Ekspor JSON berhasil (${rawRows.length} rekaman)`);
  };

  // Open Add Row Modal
  const openAddRowModal = () => {
    const initial: Record<string, any> = {};
    currentTable.columns.forEach((col) => {
      if (col.type === 'UUID') {
        initial[col.name] = crypto.randomUUID?.() || `uuid-${Date.now()}`;
      } else if (col.type === 'BOOLEAN') {
        initial[col.name] = col.defaultValue === 'false' ? false : true;
      } else if (col.type === 'INTEGER' || col.type === 'REAL') {
        initial[col.name] = 0;
      } else if (col.type === 'TIMESTAMP') {
        initial[col.name] = new Date().toISOString();
      } else {
        initial[col.name] = '';
      }
    });
    setNewRowData(initial);
    setIsAddModalOpen(true);
  };

  // Save New Row
  const handleSaveNewRow = (e: React.FormEvent) => {
    e.preventDefault();
    const updated = [newRowData, ...rawRows];
    setTableData({
      ...tableData,
      [selectedTableId]: updated,
    });
    setIsAddModalOpen(false);
    showToast('Baris baru berhasil ditambahkan');
  };

  // Delete Row
  const handleDeleteRow = (indexInPaginated: number) => {
    const targetRow = paginatedRows[indexInPaginated];
    const primaryCol = currentTable.columns.find((c) => c.isPrimary) || currentTable.columns[0];
    const identifier = targetRow[primaryCol.name];

    const updated = rawRows.filter((r) => r[primaryCol.name] !== identifier);
    setTableData({
      ...tableData,
      [selectedTableId]: updated,
    });
    showToast('Baris data berhasil dihapus');
  };

  // Type badge styling helper
  const renderTypeBadge = (type: ColumnType) => {
    switch (type) {
      case 'UUID':
        return (
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-cyan-950/80 text-cyan-400 border border-cyan-800/40">
            <Key className="w-2.5 h-2.5" />
            UUID
          </span>
        );
      case 'INTEGER':
      case 'REAL':
        return (
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-purple-950/80 text-purple-400 border border-purple-800/40">
            <Hash className="w-2.5 h-2.5" />
            {type}
          </span>
        );
      case 'BOOLEAN':
        return (
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-950/80 text-amber-400 border border-amber-800/40">
            <ToggleLeft className="w-2.5 h-2.5" />
            BOOL
          </span>
        );
      case 'TIMESTAMP':
        return (
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-blue-950/80 text-blue-400 border border-blue-800/40">
            <Calendar className="w-2.5 h-2.5" />
            TIME
          </span>
        );
      case 'TEXT':
      default:
        return (
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-950/80 text-emerald-400 border border-emerald-800/40">
            <Type className="w-2.5 h-2.5" />
            TEXT
          </span>
        );
    }
  };

  // Cell Content Formatter
  const renderCellContent = (value: any, col: ColumnDefinition, rowKey: string) => {
    if (value === null || value === undefined) {
      return <span className="text-slate-600 italic font-mono text-xs">NULL</span>;
    }

    if (col.type === 'BOOLEAN') {
      const isTrue = Boolean(value);
      return (
        <span
          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-mono font-medium ${
            isTrue
              ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
              : 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
          }`}
        >
          {isTrue ? 'true' : 'false'}
        </span>
      );
    }

    if (col.type === 'UUID' || col.isPrimary) {
      const strVal = String(value);
      const isCopied = copiedKey === `${rowKey}-${col.name}`;
      return (
        <div className="flex items-center gap-1.5 group/cell">
          <span className="font-mono text-xs text-slate-300 truncate max-w-[140px]" title={strVal}>
            {strVal}
          </span>
          <button
            onClick={() => handleCopy(strVal, `${rowKey}-${col.name}`)}
            className="p-1 rounded opacity-0 group-hover/cell:opacity-100 hover:bg-slate-800 text-slate-400 hover:text-amber-400 transition-opacity"
            title="Salin identifier"
          >
            {isCopied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
          </button>
        </div>
      );
    }

    if (col.type === 'TIMESTAMP') {
      return (
        <span className="font-mono text-xs text-slate-400 truncate max-w-[160px]" title={String(value)}>
          {String(value)}
        </span>
      );
    }

    return (
      <span className="text-xs text-slate-300 truncate max-w-[220px]" title={String(value)}>
        {String(value)}
      </span>
    );
  };

  return (
    <div
      className={`flex flex-col h-full w-full bg-[#0a0f19] text-slate-200 border border-slate-800/80 rounded-xl overflow-hidden shadow-2xl ${className}`}
    >
      {/* Toast Notification */}
      {toastMessage && (
        <div className="absolute top-4 right-6 z-50 flex items-center gap-2 px-3.5 py-2 rounded-lg bg-emerald-950/90 border border-emerald-500/50 text-emerald-300 text-xs font-medium shadow-lg backdrop-blur-md animate-fade-in">
          <Sparkles className="w-4 h-4 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Top Header & Project Context */}
      <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800/80 bg-slate-900/60 backdrop-blur-md">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400 shadow-sm">
            <Database className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold text-slate-100 uppercase tracking-wide">
                Database Visualizer & Editor
              </h2>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20 font-semibold">
                {currentTable.engine}
              </span>
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5 flex items-center gap-1.5">
              <span>Proyek:</span>
              <span className="text-slate-200 font-semibold">{projectName}</span>
              <span className="text-slate-600">|</span>
              <span className="text-slate-400">{currentTable.description}</span>
            </p>
          </div>
        </div>

        {/* Global Action Toolbar */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => setIsSchemaModalOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white bg-slate-800/80 hover:bg-slate-700/80 border border-slate-700/60 rounded-lg transition-all"
            title="Lihat DDL CREATE TABLE"
          >
            <Code className="w-3.5 h-3.5 text-amber-400" />
            <span>Schema DDL</span>
          </button>

          <div className="relative group">
            <button className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white bg-slate-800/80 hover:bg-slate-700/80 border border-slate-700/60 rounded-lg transition-all">
              <Download className="w-3.5 h-3.5 text-emerald-400" />
              <span>Ekspor Data</span>
            </button>
            <div className="absolute right-0 mt-1 w-36 bg-slate-900 border border-slate-800 rounded-lg shadow-xl opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto transition-all z-20 overflow-hidden py-1">
              <button
                onClick={handleExportCSV}
                className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800 hover:text-emerald-400 transition-colors"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>CSV File</span>
              </button>
              <button
                onClick={handleExportJSON}
                className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800 hover:text-amber-400 transition-colors"
              >
                <FileJson className="w-3.5 h-3.5" />
                <span>JSON Array</span>
              </button>
            </div>
          </div>

          <button
            onClick={handleRefresh}
            disabled={isRefreshing}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white bg-slate-800/80 hover:bg-slate-700/80 border border-slate-700/60 rounded-lg transition-all disabled:opacity-50"
            title="Refresh Schema & Data"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-cyan-400 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          <button
            onClick={openAddRowModal}
            className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-lg transition-all shadow-md shadow-amber-500/10 active:scale-95"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Tambah Baris</span>
          </button>
        </div>
      </div>

      {/* Main Workspace Layout (Sidebar + Interactive Grid) */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left Sidebar: Table Selector */}
        <aside className="w-64 border-r border-slate-800/80 bg-slate-950/40 flex flex-col shrink-0">
          <div className="p-3 border-b border-slate-800/60 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-slate-400 tracking-wider uppercase flex items-center gap-1.5">
                <TableIcon className="w-3.5 h-3.5 text-amber-500" />
                Daftar Tabel ({tables.length})
              </span>
            </div>

            {/* Engine Quick Filter Tabs */}
            <div className="grid grid-cols-4 gap-1 p-0.5 rounded-lg bg-slate-900 border border-slate-800 text-[10px] font-semibold text-center">
              {['ALL', 'Postgre', 'D1', 'SQLite'].map((engine) => (
                <button
                  key={engine}
                  onClick={() => setActiveEngineFilter(engine)}
                  className={`py-1 rounded transition-colors ${
                    activeEngineFilter === engine
                      ? 'bg-amber-500/20 text-amber-400 font-bold border border-amber-500/30'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {engine}
                </button>
              ))}
            </div>
          </div>

          {/* Table List Items */}
          <div className="flex-1 overflow-y-auto p-2 space-y-1 custom-scrollbar">
            {filteredTables.map((t) => {
              const isSelected = t.id === selectedTableId;
              const count = (tableData[t.id] || []).length;
              return (
                <button
                  key={t.id}
                  onClick={() => {
                    setSelectedTableId(t.id);
                    setCurrentPage(1);
                    setSearchQuery('');
                    setSortColumn(null);
                  }}
                  className={`w-full flex items-center justify-between p-2.5 rounded-lg text-left transition-all group ${
                    isSelected
                      ? 'bg-gradient-to-r from-amber-500/15 to-transparent border border-amber-500/40 text-slate-100 shadow-sm'
                      : 'hover:bg-slate-900/60 text-slate-400 hover:text-slate-200 border border-transparent'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`w-6 h-6 rounded flex items-center justify-center shrink-0 ${
                        isSelected
                          ? 'bg-amber-500/20 text-amber-400'
                          : 'bg-slate-900 text-slate-500 group-hover:text-slate-300'
                      }`}
                    >
                      <TableIcon className="w-3.5 h-3.5" />
                    </div>
                    <div className="truncate">
                      <div className="text-xs font-bold font-mono truncate">{t.name}</div>
                      <div className="text-[10px] text-slate-500 truncate">{t.engine}</div>
                    </div>
                  </div>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-mono shrink-0 ${
                      isSelected
                        ? 'bg-amber-500/20 text-amber-300 font-bold'
                        : 'bg-slate-900 text-slate-500 group-hover:text-slate-400'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Database Connection Summary Badge */}
          <div className="p-3 border-t border-slate-800/80 bg-slate-900/40 text-[11px] text-slate-400">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
              <span className="font-semibold text-slate-300">Live Engine Connected</span>
            </div>
            <div className="mt-1 text-[10px] text-slate-500 font-mono">
              Auto-sync: SQLite / D1 Edge / PG RLS
            </div>
          </div>
        </aside>

        {/* Right Content: Filter Bar + Interactive Data Table */}
        <section className="flex-1 flex flex-col min-w-0 bg-[#0a0f19]">
          {/* Action & Filter Bar */}
          <div className="p-3 border-b border-slate-800/80 flex items-center justify-between gap-3 bg-slate-950/20">
            <div className="relative flex-1 max-w-md">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder={`Cari dalam tabel '${currentTable.name}'...`}
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full pl-9 pr-8 py-1.5 text-xs bg-slate-900 border border-slate-800 rounded-lg text-slate-200 placeholder-slate-500 focus:outline-none focus:border-amber-500/60 focus:ring-1 focus:ring-amber-500/30 transition-all font-mono"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-3 text-xs text-slate-400">
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-slate-500">Per Halaman:</span>
                <select
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setCurrentPage(1);
                  }}
                  className="bg-slate-900 border border-slate-800 rounded px-2 py-1 text-xs text-slate-300 focus:outline-none focus:border-amber-500/50 font-mono"
                >
                  <option value={5}>5</option>
                  <option value={10}>10</option>
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                </select>
              </div>

              <div className="h-4 w-px bg-slate-800"></div>

              <span className="font-mono text-[11px]">
                {totalRows === 0
                  ? '0 baris'
                  : `${(currentPage - 1) * pageSize + 1}-${Math.min(
                      currentPage * pageSize,
                      totalRows
                    )} dari ${totalRows} baris`}
              </span>
            </div>
          </div>

          {/* Interactive Data Grid */}
          <div className="flex-1 overflow-auto custom-scrollbar">
            <table className="w-full border-collapse text-left">
              <thead className="sticky top-0 z-10 bg-slate-900/95 backdrop-blur-md border-b border-slate-800">
                <tr>
                  <th className="px-3.5 py-2.5 text-[11px] font-bold text-slate-400 tracking-wider uppercase w-12 text-center border-r border-slate-800/60">
                    #
                  </th>
                  {currentTable.columns.map((col) => {
                    const isSorted = sortColumn === col.name;
                    return (
                      <th
                        key={col.name}
                        onClick={() => handleSortToggle(col.name)}
                        className="px-4 py-2.5 text-xs font-semibold text-slate-300 hover:text-amber-400 border-r border-slate-800/60 cursor-pointer select-none group transition-colors"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-slate-200 group-hover:text-amber-400">
                              {col.name}
                            </span>
                            {renderTypeBadge(col.type)}
                            {col.isPrimary && (
                              <span className="text-[9px] font-mono px-1 py-0.2 rounded bg-amber-500/20 text-amber-400 font-bold border border-amber-500/30">
                                PK
                              </span>
                            )}
                          </div>

                          <div className="text-slate-500 group-hover:text-amber-400">
                            {isSorted ? (
                              sortDirection === 'asc' ? (
                                <ChevronUp className="w-3.5 h-3.5 text-amber-400" />
                              ) : (
                                <ChevronDown className="w-3.5 h-3.5 text-amber-400" />
                              )
                            ) : (
                              <ChevronsUpDown className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                            )}
                          </div>
                        </div>
                      </th>
                    );
                  })}
                  <th className="px-3 py-2.5 text-[11px] font-bold text-slate-400 tracking-wider uppercase text-center w-24">
                    Aksi
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {paginatedRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={currentTable.columns.length + 2}
                      className="px-6 py-12 text-center text-slate-500 text-xs"
                    >
                      <div className="flex flex-col items-center justify-center gap-2">
                        <Database className="w-8 h-8 text-slate-600 stroke-[1.5]" />
                        <span>Tidak ada baris data yang cocok dengan kriteria pencarian.</span>
                      </div>
                    </td>
                  </tr>
                ) : (
                  paginatedRows.map((row, idx) => {
                    const rowNumber = (currentPage - 1) * pageSize + idx + 1;
                    const rowKey = `row-${rowNumber}`;
                    return (
                      <tr
                        key={rowKey}
                        className="hover:bg-slate-900/50 transition-colors group/row"
                      >
                        <td className="px-3.5 py-2 text-center text-slate-500 font-mono text-[11px] border-r border-slate-800/40 select-none">
                          {rowNumber}
                        </td>
                        {currentTable.columns.map((col) => (
                          <td
                            key={col.name}
                            className="px-4 py-2 border-r border-slate-800/40 align-middle"
                          >
                            {renderCellContent(row[col.name], col, rowKey)}
                          </td>
                        ))}
                        <td className="px-3 py-2 text-center align-middle whitespace-nowrap">
                          <div className="flex items-center justify-center gap-1.5 opacity-80 group-hover/row:opacity-100 transition-opacity">
                            <button
                              onClick={() => setSelectedRowDetail(row)}
                              className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-cyan-400 transition-colors"
                              title="Lihat Detail JSON"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => handleDeleteRow(idx)}
                              className="p-1 rounded hover:bg-rose-950/40 text-slate-400 hover:text-rose-400 transition-colors"
                              title="Hapus Baris"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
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

          {/* Footer Pagination Bar */}
          <div className="px-4 py-2.5 border-t border-slate-800/80 bg-slate-950/40 flex items-center justify-between text-xs text-slate-400">
            <div className="flex items-center gap-2 font-mono text-[11px]">
              <span>Halaman</span>
              <span className="font-bold text-slate-200">{currentPage}</span>
              <span>dari</span>
              <span className="font-bold text-slate-200">{totalPages}</span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="flex items-center gap-1 px-2.5 py-1 rounded bg-slate-900 border border-slate-800 text-slate-300 hover:text-white hover:border-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Sebelumnya</span>
              </button>

              {/* Page Indicator Pills */}
              <div className="flex items-center gap-1 px-1">
                {Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNum) => (
                  <button
                    key={pageNum}
                    onClick={() => setCurrentPage(pageNum)}
                    className={`w-6 h-6 rounded text-xs font-mono transition-all ${
                      currentPage === pageNum
                        ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40 font-bold'
                        : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                    }`}
                  >
                    {pageNum}
                  </button>
                ))}
              </div>

              <button
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
                className="flex items-center gap-1 px-2.5 py-1 rounded bg-slate-900 border border-slate-800 text-slate-300 hover:text-white hover:border-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
              >
                <span>Berikutnya</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* MODAL 1: Tambah Baris Baru */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fade-in">
          <div className="w-full max-w-lg bg-slate-900 border border-slate-800 rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800 bg-slate-950/60">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400">
                  <Plus className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-100">Tambah Baris Baru</h3>
                  <p className="text-[11px] text-slate-400 font-mono">
                    Tabel: <span className="text-amber-400">{currentTable.name}</span>
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="p-1 rounded text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveNewRow} className="flex-1 overflow-y-auto p-5 space-y-4 custom-scrollbar">
              {currentTable.columns.map((col) => (
                <div key={col.name} className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-mono font-medium text-slate-300 flex items-center gap-1.5">
                      <span>{col.name}</span>
                      {col.isPrimary && (
                        <span className="text-[9px] font-mono px-1 py-0.2 rounded bg-amber-500/20 text-amber-400 font-bold border border-amber-500/30">
                          PRIMARY
                        </span>
                      )}
                    </label>
                    <div className="flex items-center gap-2">
                      {renderTypeBadge(col.type)}
                      {col.isNullable && (
                        <span className="text-[10px] text-slate-500">Nullable</span>
                      )}
                    </div>
                  </div>

                  {col.type === 'BOOLEAN' ? (
                    <div className="flex items-center gap-3 pt-1">
                      <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-300">
                        <input
                          type="radio"
                          name={`field-${col.name}`}
                          checked={newRowData[col.name] === true}
                          onChange={() => setNewRowData({ ...newRowData, [col.name]: true })}
                          className="accent-amber-400"
                        />
                        <span>true</span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-300">
                        <input
                          type="radio"
                          name={`field-${col.name}`}
                          checked={newRowData[col.name] === false}
                          onChange={() => setNewRowData({ ...newRowData, [col.name]: false })}
                          className="accent-amber-400"
                        />
                        <span>false</span>
                      </label>
                    </div>
                  ) : col.type === 'INTEGER' || col.type === 'REAL' ? (
                    <input
                      type="number"
                      value={newRowData[col.name] ?? ''}
                      onChange={(e) =>
                        setNewRowData({
                          ...newRowData,
                          [col.name]: e.target.value === '' ? '' : Number(e.target.value),
                        })
                      }
                      className="w-full px-3 py-2 text-xs bg-slate-950 border border-slate-800 rounded-lg text-slate-200 focus:outline-none focus:border-amber-500 font-mono"
                      placeholder={`Masukkan nilai angka`}
                      required={!col.isNullable}
                    />
                  ) : (
                    <input
                      type="text"
                      value={newRowData[col.name] ?? ''}
                      onChange={(e) =>
                        setNewRowData({ ...newRowData, [col.name]: e.target.value })
                      }
                      className="w-full px-3 py-2 text-xs bg-slate-950 border border-slate-800 rounded-lg text-slate-200 focus:outline-none focus:border-amber-500 font-mono"
                      placeholder={`Masukkan ${col.type.toLowerCase()}...`}
                      required={!col.isNullable}
                    />
                  )}
                </div>
              ))}

              <div className="pt-4 border-t border-slate-800 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-400 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-lg transition-all shadow-md shadow-amber-500/20"
                >
                  Simpan Baris
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: DDL Schema View Modal */}
      {isSchemaModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fade-in">
          <div className="w-full max-w-2xl bg-slate-900 border border-slate-800 rounded-xl shadow-2xl overflow-hidden flex flex-col">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800 bg-slate-950/60">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                  <Code className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-100">DDL Schema Viewer</h3>
                  <p className="text-[11px] text-slate-400 font-mono">
                    Engine: <span className="text-amber-400">{currentTable.engine}</span> | Tabel:{' '}
                    <span className="text-emerald-400">{currentTable.name}</span>
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsSchemaModalOpen(false)}
                className="p-1 rounded text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div className="text-xs text-slate-400">
                  Definisi SQL untuk migrasi Cloudflare D1 / SQLite / PostgreSQL:
                </div>
                <button
                  onClick={() => handleCopy(currentTable.ddl, 'schema-ddl')}
                  className="flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded transition-all"
                >
                  {copiedKey === 'schema-ddl' ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      <span className="text-emerald-400">Tersalin!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-amber-400" />
                      <span>Salin DDL</span>
                    </>
                  )}
                </button>
              </div>

              <div className="relative rounded-lg bg-slate-950 border border-slate-800/80 p-4 font-mono text-xs text-amber-300/90 overflow-x-auto max-h-80 leading-relaxed custom-scrollbar">
                <pre>{currentTable.ddl}</pre>
              </div>

              {/* Column Schema Summary */}
              <div className="border border-slate-800 rounded-lg overflow-hidden">
                <div className="bg-slate-950/60 px-3 py-2 text-[11px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-800">
                  Daftar Kolom Schema
                </div>
                <div className="divide-y divide-slate-800/60 max-h-40 overflow-y-auto custom-scrollbar">
                  {currentTable.columns.map((c) => (
                    <div key={c.name} className="flex items-center justify-between px-3 py-1.5 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-slate-200">{c.name}</span>
                        {c.isPrimary && (
                          <span className="text-[9px] font-mono px-1 rounded bg-amber-500/20 text-amber-400 font-bold">
                            PRIMARY KEY
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 font-mono text-[11px]">
                        {renderTypeBadge(c.type)}
                        <span className="text-slate-500">
                          {c.isNullable ? 'NULL' : 'NOT NULL'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="px-5 py-3 border-t border-slate-800 bg-slate-950/40 flex justify-end">
              <button
                onClick={() => setIsSchemaModalOpen(false)}
                className="px-4 py-1.5 text-xs font-semibold text-slate-300 bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: Row Detail Inspector Modal */}
      {selectedRowDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fade-in">
          <div className="w-full max-w-lg bg-slate-900 border border-slate-800 rounded-xl shadow-2xl overflow-hidden flex flex-col">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800 bg-slate-950/60">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
                  <Info className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-100">Detail Rekaman Data</h3>
                  <p className="text-[11px] text-slate-400 font-mono">
                    Tabel: <span className="text-amber-400">{currentTable.name}</span>
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSelectedRowDetail(null)}
                className="p-1 rounded text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-400">Format JSON Lengkap:</span>
                <button
                  onClick={() =>
                    handleCopy(JSON.stringify(selectedRowDetail, null, 2), 'row-json')
                  }
                  className="flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded transition-all"
                >
                  {copiedKey === 'row-json' ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      <span className="text-emerald-400">Tersalin!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-cyan-400" />
                      <span>Salin JSON</span>
                    </>
                  )}
                </button>
              </div>

              <div className="rounded-lg bg-slate-950 border border-slate-800/80 p-4 font-mono text-xs text-emerald-400 overflow-x-auto max-h-72 leading-relaxed custom-scrollbar">
                <pre>{JSON.stringify(selectedRowDetail, null, 2)}</pre>
              </div>
            </div>

            <div className="px-5 py-3 border-t border-slate-800 bg-slate-950/40 flex justify-end">
              <button
                onClick={() => setSelectedRowDetail(null)}
                className="px-4 py-1.5 text-xs font-semibold text-slate-300 bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors"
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

export default HubDatabaseVisualizerTab;
