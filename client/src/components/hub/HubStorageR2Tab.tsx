import React, { useState, useMemo, useRef } from 'react';
import {
  Cloud,
  HardDrive,
  UploadCloud,
  Download,
  Trash2,
  Copy,
  Check,
  Search,
  Grid,
  List,
  Filter,
  File,
  FileText,
  FileCode,
  FileImage,
  FileVideo,
  FileArchive,
  ExternalLink,
  Eye,
  RefreshCw,
  Plus,
  AlertCircle,
  CheckCircle2,
  Layers,
  Shield,
  Zap,
  Sparkles,
  X,
  ChevronDown,
  ArrowUpDown,
  Server,
  Globe,
  Database,
  Info,
  Clock,
  FolderOpen
} from 'lucide-react';

export type FileCategory = 'all' | 'images' | 'documents' | 'videos' | 'code';
export type ViewMode = 'grid' | 'list';
export type SortOption = 'date-desc' | 'date-asc' | 'name-asc' | 'name-desc' | 'size-desc' | 'size-asc';

export interface R2FileItem {
  id: string;
  name: string;
  bucket: string;
  sizeBytes: number;
  category: FileCategory;
  mimeType: string;
  lastModified: string;
  etag: string;
  cdnUrl: string;
  thumbnailUrl?: string;
  isPublic: boolean;
  downloadsCount: number;
}

export interface R2Bucket {
  id: string;
  name: string;
  region: string;
  customDomain: string;
  isPublic: boolean;
  corsEnabled: boolean;
  description: string;
}

export interface HubStorageR2TabProps {
  projectSlug?: string;
  className?: string;
}

const DEFAULT_BUCKETS: R2Bucket[] = [
  {
    id: 'artaloka-public-assets',
    name: 'artaloka-public-assets',
    region: 'APAC (Singapore / WNAM)',
    customDomain: 'https://cdn.artaloka.com/assets',
    isPublic: true,
    corsEnabled: true,
    description: 'Public static media, studio brand graphics, canvas assets, and icons.'
  },
  {
    id: 'user-avatars',
    name: 'user-avatars',
    region: 'APAC (Auto Multi-Region)',
    customDomain: 'https://avatars.artaloka.com',
    isPublic: true,
    corsEnabled: true,
    description: 'User profile pictures, generated agent avatars, and team photos.'
  },
  {
    id: 'project-backups',
    name: 'project-backups',
    region: 'APAC (Encrypted At Rest)',
    customDomain: 'https://storage-r2.internal.artaloka.com/backups',
    isPublic: false,
    corsEnabled: false,
    description: 'PostgreSQL snapshots, Skript protocol states, and studio cold storage.'
  }
];

const INITIAL_FILES: R2FileItem[] = [
  // Bucket 1: artaloka-public-assets
  {
    id: 'f-1',
    name: 'artaloka-symbol-brand.svg',
    bucket: 'artaloka-public-assets',
    sizeBytes: 34200,
    category: 'images',
    mimeType: 'image/svg+xml',
    lastModified: '2026-03-30 08:14',
    etag: '"7f2e1a90c4d8b5"',
    cdnUrl: 'https://cdn.artaloka.com/assets/artaloka-symbol-brand.svg',
    thumbnailUrl: 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 24 24" fill="none" stroke="%23f59e0b" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>',
    isPublic: true,
    downloadsCount: 1420
  },
  {
    id: 'f-2',
    name: 'hero-showcase-canvas.webp',
    bucket: 'artaloka-public-assets',
    sizeBytes: 1258291, // 1.2 MB
    category: 'images',
    mimeType: 'image/webp',
    lastModified: '2026-03-29 19:40',
    etag: '"5a3b9f81d2e4c0"',
    cdnUrl: 'https://cdn.artaloka.com/assets/hero-showcase-canvas.webp',
    thumbnailUrl: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=400&auto=format&fit=crop&q=80',
    isPublic: true,
    downloadsCount: 8940
  },
  {
    id: 'f-3',
    name: 'product-roadmap-2026.pdf',
    bucket: 'artaloka-public-assets',
    sizeBytes: 3565158, // 3.4 MB
    category: 'documents',
    mimeType: 'application/pdf',
    lastModified: '2026-03-28 11:22',
    etag: '"8c9d0e1f2a3b4c"',
    cdnUrl: 'https://cdn.artaloka.com/assets/product-roadmap-2026.pdf',
    isPublic: true,
    downloadsCount: 312
  },
  {
    id: 'f-4',
    name: 'artastudio-theme-dark.json',
    bucket: 'artaloka-public-assets',
    sizeBytes: 18432,
    category: 'code',
    mimeType: 'application/json',
    lastModified: '2026-03-30 04:15',
    etag: '"3b4c5d6e7f8a9b"',
    cdnUrl: 'https://cdn.artaloka.com/assets/artastudio-theme-dark.json',
    isPublic: true,
    downloadsCount: 641
  },
  {
    id: 'f-5',
    name: 'marketing-showcase-clip.mp4',
    bucket: 'artaloka-public-assets',
    sizeBytes: 19398656, // 18.5 MB
    category: 'videos',
    mimeType: 'video/mp4',
    lastModified: '2026-03-27 16:50',
    etag: '"1a2b3c4d5e6f7a"',
    cdnUrl: 'https://cdn.artaloka.com/assets/marketing-showcase-clip.mp4',
    isPublic: true,
    downloadsCount: 2150
  },
  {
    id: 'f-6',
    name: 'texture-canvas-pattern.png',
    bucket: 'artaloka-public-assets',
    sizeBytes: 870400, // 850 KB
    category: 'images',
    mimeType: 'image/png',
    lastModified: '2026-03-25 14:02',
    etag: '"9e8d7c6b5a4f3e"',
    cdnUrl: 'https://cdn.artaloka.com/assets/texture-canvas-pattern.png',
    thumbnailUrl: 'https://images.unsplash.com/photo-1579783900882-c0d3dad7b119?w=400&auto=format&fit=crop&q=80',
    isPublic: true,
    downloadsCount: 1780
  },
  {
    id: 'f-7',
    name: 'typography-config.json',
    bucket: 'artaloka-public-assets',
    sizeBytes: 12288,
    category: 'code',
    mimeType: 'application/json',
    lastModified: '2026-03-24 10:30',
    etag: '"4f5e6d7c8b9a0f"',
    cdnUrl: 'https://cdn.artaloka.com/assets/typography-config.json',
    isPublic: true,
    downloadsCount: 195
  },

  // Bucket 2: user-avatars
  {
    id: 'f-8',
    name: 'avatar-chusni-master.webp',
    bucket: 'user-avatars',
    sizeBytes: 148480, // 145 KB
    category: 'images',
    mimeType: 'image/webp',
    lastModified: '2026-03-29 18:20',
    etag: '"2c3d4e5f6a7b8c"',
    cdnUrl: 'https://avatars.artaloka.com/avatar-chusni-master.webp',
    thumbnailUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=400&auto=format&fit=crop&q=80',
    isPublic: true,
    downloadsCount: 890
  },
  {
    id: 'f-9',
    name: 'avatar-sarah-lead.webp',
    bucket: 'user-avatars',
    sizeBytes: 122880, // 120 KB
    category: 'images',
    mimeType: 'image/webp',
    lastModified: '2026-03-28 14:10',
    etag: '"6e7f8a9b0c1d2e"',
    cdnUrl: 'https://avatars.artaloka.com/avatar-sarah-lead.webp',
    thumbnailUrl: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=400&auto=format&fit=crop&q=80',
    isPublic: true,
    downloadsCount: 540
  },
  {
    id: 'f-10',
    name: 'avatar-default-bot.png',
    bucket: 'user-avatars',
    sizeBytes: 100352, // 98 KB
    category: 'images',
    mimeType: 'image/png',
    lastModified: '2026-03-20 09:00',
    etag: '"0a1b2c3d4e5f6a"',
    cdnUrl: 'https://avatars.artaloka.com/avatar-default-bot.png',
    thumbnailUrl: 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 24 24" fill="none" stroke="%2310b981" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="3" rx="2"/><circle cx="9" cy="9" r="2"/><circle cx="15" cy="9" r="2"/><path d="M8 15h8"/></svg>',
    isPublic: true,
    downloadsCount: 4210
  },
  {
    id: 'f-11',
    name: 'avatar-guest-placeholder.svg',
    bucket: 'user-avatars',
    sizeBytes: 15360,
    category: 'images',
    mimeType: 'image/svg+xml',
    lastModified: '2026-03-15 12:00',
    etag: '"3d4e5f6a7b8c9d"',
    cdnUrl: 'https://avatars.artaloka.com/avatar-guest-placeholder.svg',
    thumbnailUrl: 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 24 24" fill="none" stroke="%2364748b" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
    isPublic: true,
    downloadsCount: 15200
  },

  // Bucket 3: project-backups
  {
    id: 'f-12',
    name: 'artaloka-db-snapshot-2026-03-30.sql.gz',
    bucket: 'project-backups',
    sizeBytes: 880803840, // 840 MB
    category: 'code',
    mimeType: 'application/gzip',
    lastModified: '2026-03-30 02:00',
    etag: '"aa11bb22cc33dd"',
    cdnUrl: 'https://storage-r2.internal.artaloka.com/backups/artaloka-db-snapshot-2026-03-30.sql.gz',
    isPublic: false,
    downloadsCount: 4
  },
  {
    id: 'f-13',
    name: 'client-bundle-v1.4.2.tar.gz',
    bucket: 'project-backups',
    sizeBytes: 130023424, // 124 MB
    category: 'code',
    mimeType: 'application/x-tar',
    lastModified: '2026-03-29 23:15',
    etag: '"ee44ff55aa66bb"',
    cdnUrl: 'https://storage-r2.internal.artaloka.com/backups/client-bundle-v1.4.2.tar.gz',
    isPublic: false,
    downloadsCount: 12
  },
  {
    id: 'f-14',
    name: 'skript-protocol-engine.dump',
    bucket: 'project-backups',
    sizeBytes: 47185920, // 45 MB
    category: 'code',
    mimeType: 'application/octet-stream',
    lastModified: '2026-03-29 04:30',
    etag: '"77cc88dd99ee00"',
    cdnUrl: 'https://storage-r2.internal.artaloka.com/backups/skript-protocol-engine.dump',
    isPublic: false,
    downloadsCount: 9
  }
];

function formatBytes(bytes: number, decimals = 1): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
}

export const HubStorageR2Tab: React.FC<HubStorageR2TabProps> = ({
  projectSlug = 'artaloka-main',
  className = ''
}) => {
  // State
  const [buckets, setBuckets] = useState<R2Bucket[]>(DEFAULT_BUCKETS);
  const [activeBucketId, setActiveBucketId] = useState<string>('artaloka-public-assets');
  const [files, setFiles] = useState<R2FileItem[]>(INITIAL_FILES);
  const [selectedCategory, setSelectedCategory] = useState<FileCategory>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [sortOption, setSortOption] = useState<SortOption>('date-desc');
  const [copiedUrlId, setCopiedUrlId] = useState<string | null>(null);
  const [activePreviewFile, setActivePreviewFile] = useState<R2FileItem | null>(null);
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [isDragOver, setIsDragOver] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isCreateBucketOpen, setIsCreateBucketOpen] = useState<boolean>(false);
  const [newBucketName, setNewBucketName] = useState<string>('');
  const [newBucketIsPublic, setNewBucketIsPublic] = useState<boolean>(true);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Active bucket object
  const activeBucket = useMemo(() => {
    return buckets.find((b) => b.id === activeBucketId) || buckets[0];
  }, [buckets, activeBucketId]);

  // Quota computations (Across entire account for 10 GB Free Tier)
  const totalAccountBytes = useMemo(() => {
    return files.reduce((acc, f) => acc + f.sizeBytes, 0);
  }, [files]);

  const freeTierBytes = 10 * 1024 * 1024 * 1024; // 10 GB
  const usedGigabytes = (totalAccountBytes / (1024 * 1024 * 1024)).toFixed(1);
  const quotaPercent = Math.min(Math.round((totalAccountBytes / freeTierBytes) * 100), 100);

  // Active bucket filtered files
  const filteredFiles = useMemo(() => {
    return files
      .filter((file) => file.bucket === activeBucketId)
      .filter((file) => {
        if (selectedCategory === 'all') return true;
        return file.category === selectedCategory;
      })
      .filter((file) => {
        if (!searchQuery.trim()) return true;
        return (
          file.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
          file.mimeType.toLowerCase().includes(searchQuery.toLowerCase())
        );
      })
      .sort((a, b) => {
        switch (sortOption) {
          case 'date-desc':
            return new Date(b.lastModified).getTime() - new Date(a.lastModified).getTime();
          case 'date-asc':
            return new Date(a.lastModified).getTime() - new Date(b.lastModified).getTime();
          case 'name-asc':
            return a.name.localeCompare(b.name);
          case 'name-desc':
            return b.name.localeCompare(a.name);
          case 'size-desc':
            return b.sizeBytes - a.sizeBytes;
          case 'size-asc':
            return a.sizeBytes - b.sizeBytes;
          default:
            return 0;
        }
      });
  }, [files, activeBucketId, selectedCategory, searchQuery, sortOption]);

  // Helper Toast
  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 3000);
  };

  // Actions
  const handleCopyCdnUrl = (file: R2FileItem, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    navigator.clipboard.writeText(file.cdnUrl);
    setCopiedUrlId(file.id);
    showToast(`Copied CDN URL: ${file.name}`);
    setTimeout(() => {
      setCopiedUrlId(null);
    }, 2000);
  };

  const handleDeleteFile = (fileId: string, fileName: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (window.confirm(`Are you sure you want to delete "${fileName}" from Cloudflare R2? This action cannot be undone.`)) {
      setFiles((prev) => prev.filter((f) => f.id !== fileId));
      if (activePreviewFile?.id === fileId) {
        setActivePreviewFile(null);
      }
      showToast(`Deleted ${fileName}`);
    }
  };

  const handleDownloadFile = (file: R2FileItem, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    // Simulate browser download anchor
    const link = document.createElement('a');
    link.href = file.thumbnailUrl || file.cdnUrl;
    link.download = file.name;
    link.target = '_blank';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast(`Downloading ${file.name}`);
  };

  // Upload Simulation
  const simulateUpload = (uploadedFiles: FileList | File[]) => {
    if (!uploadedFiles || uploadedFiles.length === 0) return;
    setIsUploading(true);
    setUploadProgress(15);

    const interval = setInterval(() => {
      setUploadProgress((prev) => {
        if (prev >= 90) {
          clearInterval(interval);
          return 95;
        }
        return prev + 25;
      });
    }, 180);

    setTimeout(() => {
      clearInterval(interval);
      setUploadProgress(100);

      const newItems: R2FileItem[] = Array.from(uploadedFiles).map((file, idx) => {
        let cat: FileCategory = 'documents';
        if (file.type.startsWith('image/')) cat = 'images';
        else if (file.type.startsWith('video/')) cat = 'videos';
        else if (file.type.includes('json') || file.type.includes('javascript') || file.name.endsWith('.sql')) cat = 'code';

        const cdnBase = activeBucket.customDomain;
        return {
          id: `f-${Date.now()}-${idx}`,
          name: file.name,
          bucket: activeBucketId,
          sizeBytes: file.size || 1024 * 45,
          category: cat,
          mimeType: file.type || 'application/octet-stream',
          lastModified: new Date().toISOString().replace('T', ' ').substring(0, 16),
          etag: `"${Math.random().toString(16).substring(2, 10)}"`,
          cdnUrl: `${cdnBase}/${file.name}`,
          isPublic: activeBucket.isPublic,
          downloadsCount: 0
        };
      });

      setFiles((prev) => [...newItems, ...prev]);
      setIsUploading(false);
      setUploadProgress(0);
      showToast(`Successfully uploaded ${newItems.length} file(s) to ${activeBucket.name}`);
    }, 900);
  };

  // Drag and drop handlers
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(true);
  };

  const handleDragLeave = () => {
    setIsDragOver(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      simulateUpload(e.dataTransfer.files);
    }
  };

  // Create Bucket handler
  const handleCreateBucket = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newBucketName.toLowerCase().replace(/[^a-z0-9-]/g, '-').trim();
    if (!cleanName) return;

    if (buckets.some((b) => b.name === cleanName)) {
      alert('Bucket already exists');
      return;
    }

    const newBucket: R2Bucket = {
      id: cleanName,
      name: cleanName,
      region: 'APAC (Auto Multi-Region)',
      customDomain: newBucketIsPublic
        ? `https://${cleanName}.artaloka.com`
        : `https://storage-r2.internal.artaloka.com/${cleanName}`,
      isPublic: newBucketIsPublic,
      corsEnabled: true,
      description: `User-provisioned bucket for project ${projectSlug}.`
    };

    setBuckets((prev) => [...prev, newBucket]);
    setActiveBucketId(newBucket.id);
    setNewBucketName('');
    setIsCreateBucketOpen(false);
    showToast(`Provisioned bucket: ${newBucket.name}`);
  };

  // Render File Icon
  const renderCategoryIcon = (category: FileCategory, mimeType?: string, className = 'w-5 h-5') => {
    switch (category) {
      case 'images':
        return <FileImage className={`${className} text-emerald-400`} />;
      case 'videos':
        return <FileVideo className={`${className} text-purple-400`} />;
      case 'code':
        return <FileCode className={`${className} text-amber-400`} />;
      case 'documents':
      default:
        return <FileText className={`${className} text-blue-400`} />;
    }
  };

  return (
    <div className={`space-y-6 text-slate-200 ${className}`}>
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center space-x-2 px-4 py-2.5 rounded-xl bg-slate-900 border border-amber-500/40 text-amber-300 shadow-2xl animate-in fade-in slide-in-from-bottom-2">
          <CheckCircle2 className="w-4 h-4 text-amber-400 shrink-0" />
          <span className="text-xs font-mono font-medium">{toastMessage}</span>
        </div>
      )}

      {/* 1. Quota & Free Tier Header */}
      <div className="rounded-2xl border border-slate-800 bg-[#0c121e] p-5 shadow-lg relative overflow-hidden">
        {/* Glow Background Gradient Accent */}
        <div className="absolute -top-16 -right-16 w-64 h-64 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-16 -left-16 w-64 h-64 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <div className="p-2 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400">
                <Cloud className="w-6 h-6" />
              </div>
              <h2 className="text-lg sm:text-xl font-bold tracking-tight text-white flex items-center gap-2">
                Cloudflare R2 Object Storage (Zero Egress Fees)
              </h2>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-950/80 text-emerald-400 border border-emerald-500/30 flex items-center gap-1 font-semibold">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                S3 Compatible API
              </span>
            </div>
            <p className="text-xs text-slate-400 max-w-2xl leading-relaxed">
              Global multi-region object storage with zero egress fees. Host public media assets, client bundles,
              user avatar uploads, and database dumps backed by Cloudflare edge caching.
            </p>
          </div>

          {/* Bandwidth Saved Badge */}
          <div className="shrink-0 flex items-center gap-3 bg-[#080d16] p-3 rounded-xl border border-slate-800">
            <div className="p-2.5 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              <Zap className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[11px] font-mono text-slate-400 uppercase tracking-wider">Bandwidth Saved</div>
              <div className="text-base font-bold text-emerald-400 flex items-center gap-1.5">
                <span>100% Free Egress Bandwidth</span>
              </div>
              <div className="text-[10px] text-slate-500">
                164.2 GB served • <span className="text-emerald-400/90 font-mono">$0.00 billable data transfer</span>
              </div>
            </div>
          </div>
        </div>

        {/* Quota Progress Meter */}
        <div className="mt-5 pt-4 border-t border-slate-800/80 grid grid-cols-1 md:grid-cols-4 gap-4 items-center">
          <div className="md:col-span-3 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-300 flex items-center gap-2">
                <HardDrive className="w-4 h-4 text-amber-400" />
                Cloudflare R2 Free Tier Storage Quota:
                <strong className="text-amber-400 font-mono">{usedGigabytes} GB / 10.0 GB (Free Tier)</strong>
              </span>
              <span className="font-mono text-[11px] text-slate-400">
                {quotaPercent}% used • {(10 - parseFloat(usedGigabytes)).toFixed(1)} GB remaining
              </span>
            </div>

            {/* Visual Progress Bar with green/amber color */}
            <div className="w-full h-3 bg-slate-900 rounded-full overflow-hidden p-0.5 border border-slate-800">
              <div
                className={`h-full rounded-full transition-all duration-700 ${
                  quotaPercent > 80
                    ? 'bg-amber-500 shadow-amber-500/50 shadow-sm'
                    : 'bg-gradient-to-r from-emerald-500 via-teal-400 to-amber-400 shadow-emerald-500/50 shadow-sm'
                }`}
                style={{ width: `${Math.max(quotaPercent, 5)}%` }}
              />
            </div>
          </div>

          <div className="bg-slate-900/60 p-2.5 rounded-xl border border-slate-800/80 flex items-center justify-between text-xs">
            <span className="text-slate-400">Class A Operations:</span>
            <span className="font-mono text-slate-200 font-bold">4,120 / 1M Free</span>
          </div>
        </div>
      </div>

      {/* 2. Bucket Selector & Active Bucket Details */}
      <div className="rounded-2xl border border-slate-800 bg-[#0c121e] p-5 shadow-lg space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center space-x-2">
            <Layers className="w-4 h-4 text-amber-400" />
            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-300">
              Select R2 Storage Bucket
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setIsCreateBucketOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 transition-colors shadow-sm cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Create Bucket
          </button>
        </div>

        {/* Modal / Inlined form to create bucket */}
        {isCreateBucketOpen && (
          <form
            onSubmit={handleCreateBucket}
            className="p-4 rounded-xl bg-slate-900/90 border border-amber-500/30 space-y-3 animate-in fade-in"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-amber-400 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                Provision New Cloudflare R2 Bucket
              </span>
              <button
                type="button"
                onClick={() => setIsCreateBucketOpen(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="text-[11px] text-slate-400 block mb-1">Bucket Identifier</label>
                <input
                  type="text"
                  placeholder="e.g. artaloka-build-artifacts"
                  value={newBucketName}
                  onChange={(e) => setNewBucketName(e.target.value)}
                  className="w-full bg-[#080d16] border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-amber-400"
                  required
                />
              </div>
              <div>
                <label className="text-[11px] text-slate-400 block mb-1">Access Policy</label>
                <select
                  value={newBucketIsPublic ? 'public' : 'private'}
                  onChange={(e) => setNewBucketIsPublic(e.target.value === 'public')}
                  className="w-full bg-[#080d16] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-amber-400"
                >
                  <option value="public">Public CDN Enabled</option>
                  <option value="private">Private (S3 Authenticated)</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setIsCreateBucketOpen(false)}
                className="px-3 py-1 text-xs text-slate-400 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1 text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-lg"
              >
                Create Bucket
              </button>
            </div>
          </form>
        )}

        {/* Bucket Cards Carousel/Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {buckets.map((bucket) => {
            const isSelected = bucket.id === activeBucketId;
            const bucketFileCount = files.filter((f) => f.bucket === bucket.id).length;
            const bucketBytes = files
              .filter((f) => f.bucket === bucket.id)
              .reduce((sum, f) => sum + f.sizeBytes, 0);

            return (
              <div
                key={bucket.id}
                onClick={() => setActiveBucketId(bucket.id)}
                className={`p-4 rounded-xl border text-left cursor-pointer transition-all duration-200 relative ${
                  isSelected
                    ? 'border-amber-500/60 bg-amber-500/10 shadow-lg shadow-amber-500/5'
                    : 'border-slate-800 bg-[#080d16] hover:border-slate-700 hover:bg-slate-900/60'
                }`}
              >
                {isSelected && (
                  <span className="absolute top-3 right-3 flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500" />
                  </span>
                )}
                <div className="flex items-center gap-2 mb-1.5">
                  <Database className={`w-4 h-4 ${isSelected ? 'text-amber-400' : 'text-slate-400'}`} />
                  <span className={`text-xs font-bold font-mono truncate ${isSelected ? 'text-white' : 'text-slate-300'}`}>
                    {bucket.name}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-[10px] mb-2 font-mono">
                  <span
                    className={`px-1.5 py-0.5 rounded ${
                      bucket.isPublic
                        ? 'bg-emerald-950/80 text-emerald-400 border border-emerald-800/60'
                        : 'bg-slate-800 text-slate-400 border border-slate-700'
                    }`}
                  >
                    {bucket.isPublic ? 'Public CDN' : 'Private'}
                  </span>
                  <span className="text-slate-400">{bucketFileCount} items</span>
                  <span className="text-slate-500">•</span>
                  <span className="text-slate-400">{formatBytes(bucketBytes)}</span>
                </div>
                <p className="text-[11px] text-slate-400 line-clamp-1">{bucket.description}</p>
              </div>
            );
          })}
        </div>

        {/* Active Bucket Status Banner */}
        <div className="p-3.5 rounded-xl bg-[#080d16] border border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-slate-400 flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5 text-cyan-400" />
              Public CDN Endpoint:
            </span>
            <code className="text-[11px] font-mono text-cyan-300 bg-cyan-950/40 border border-cyan-800/50 px-2 py-0.5 rounded select-all">
              {activeBucket.customDomain}
            </code>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(activeBucket.customDomain);
                showToast('Copied bucket CDN URL');
              }}
              className="text-slate-400 hover:text-slate-200 transition-colors p-1"
              title="Copy bucket base URL"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex items-center gap-4 text-[11px] text-slate-400 font-mono">
            <span>Region: <span className="text-slate-200">{activeBucket.region}</span></span>
            <span>CORS: <span className="text-emerald-400">GET, HEAD, PUT</span></span>
          </div>
        </div>
      </div>

      {/* 3. Drag and Drop Upload Dropzone */}
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`p-6 rounded-2xl border-2 border-dashed transition-all duration-200 text-center relative ${
          isDragOver
            ? 'border-amber-400 bg-amber-500/10 scale-[1.005]'
            : 'border-slate-800 bg-[#0c121e]/80 hover:border-slate-700'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files) simulateUpload(e.target.files);
          }}
        />

        {isUploading ? (
          <div className="space-y-3 py-2 max-w-md mx-auto">
            <div className="flex items-center justify-between text-xs text-amber-400 font-mono">
              <span className="flex items-center gap-2">
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                Uploading to Cloudflare R2 ({activeBucket.name})...
              </span>
              <span>{uploadProgress}%</span>
            </div>
            <div className="w-full h-2 bg-slate-900 rounded-full overflow-hidden border border-slate-800">
              <div
                className="h-full bg-amber-500 transition-all duration-200"
                style={{ width: `${uploadProgress}%` }}
              />
            </div>
            <p className="text-[11px] text-slate-500">Writing multi-part chunk payload to edge...</p>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center space-y-2.5">
            <div className="p-3 rounded-full bg-slate-900 border border-slate-800 text-amber-400">
              <UploadCloud className="w-6 h-6" />
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-200">
                Drag &amp; drop files here to upload to{' '}
                <span className="text-amber-400 font-mono">`{activeBucket.name}`</span>
              </p>
              <p className="text-xs text-slate-400 mt-0.5">
                Supports images, documents, videos, and code up to 5 TB per object (S3 Multi-part compatible).
              </p>
            </div>
            <div className="pt-1">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 hover:border-slate-600 transition-colors cursor-pointer inline-flex items-center gap-2"
              >
                <FolderOpen className="w-4 h-4 text-amber-400" />
                Select File from Disk
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 4. Interactive File Explorer */}
      <div className="rounded-2xl border border-slate-800 bg-[#0c121e] p-5 shadow-lg space-y-4">
        {/* Explorer Header Controls */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-slate-800">
          {/* Search Box */}
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder="Search file name or extension..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-[#080d16] border border-slate-800 rounded-xl pl-9 pr-8 py-2 text-xs text-slate-200 focus:outline-none focus:border-amber-400 transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Category Filter Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: 'All Files' },
                { id: 'images', label: 'Images' },
                { id: 'documents', label: 'Documents' },
                { id: 'videos', label: 'Videos' },
                { id: 'code', label: 'Code / JSON' }
              ] as const
            ).map((cat) => {
              const active = selectedCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-amber-500 text-slate-950 font-bold shadow'
                      : 'text-slate-400 hover:text-slate-200 bg-[#080d16] hover:bg-slate-900 border border-slate-800'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>

          {/* View Toggles & Sorting */}
          <div className="flex items-center space-x-2 shrink-0">
            {/* Sort Selector */}
            <select
              value={sortOption}
              onChange={(e) => setSortOption(e.target.value as SortOption)}
              className="bg-[#080d16] border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-300 focus:outline-none focus:border-amber-400 cursor-pointer"
            >
              <option value="date-desc">Newest First</option>
              <option value="date-asc">Oldest First</option>
              <option value="name-asc">Name (A-Z)</option>
              <option value="name-desc">Name (Z-A)</option>
              <option value="size-desc">Largest First</option>
              <option value="size-asc">Smallest First</option>
            </select>

            {/* View Mode Toggle */}
            <div className="flex items-center bg-[#080d16] border border-slate-800 rounded-lg p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`p-1.5 rounded-md transition-colors ${
                  viewMode === 'grid'
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
                title="Grid View (Thumbnails)"
              >
                <Grid className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`p-1.5 rounded-md transition-colors ${
                  viewMode === 'list'
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
                title="List View (Details)"
              >
                <List className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Empty State */}
        {filteredFiles.length === 0 && (
          <div className="py-14 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-slate-900 border border-slate-800 text-slate-500 mx-auto flex items-center justify-center">
              <File className="w-6 h-6" />
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-300">No objects found</p>
              <p className="text-xs text-slate-500 mt-1">
                {searchQuery
                  ? `No files match query "${searchQuery}" in ${activeBucket.name}`
                  : `Bucket ${activeBucket.name} is currently empty.`}
              </p>
            </div>
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="text-xs text-amber-400 hover:underline"
              >
                Clear search filter
              </button>
            )}
          </div>
        )}

        {/* View Mode: GRID VIEW */}
        {viewMode === 'grid' && filteredFiles.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {filteredFiles.map((file) => {
              const isCopied = copiedUrlId === file.id;

              return (
                <div
                  key={file.id}
                  onClick={() => setActivePreviewFile(file)}
                  className="group rounded-xl border border-slate-800 bg-[#080d16] overflow-hidden hover:border-slate-700 hover:shadow-xl transition-all flex flex-col justify-between cursor-pointer"
                >
                  {/* Thumbnail / Header Preview */}
                  <div className="h-32 bg-slate-900/60 relative overflow-hidden flex items-center justify-center border-b border-slate-800/80">
                    {file.thumbnailUrl ? (
                      file.mimeType.includes('svg') ? (
                        <div
                          className="w-16 h-16 p-2 flex items-center justify-center transition-transform group-hover:scale-105"
                          dangerouslySetInnerHTML={{ __html: file.thumbnailUrl.replace('data:image/svg+xml;utf8,', '') }}
                        />
                      ) : (
                        <img
                          src={file.thumbnailUrl}
                          alt={file.name}
                          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                          loading="lazy"
                        />
                      )
                    ) : (
                      <div className="flex flex-col items-center justify-center p-4 text-center">
                        {renderCategoryIcon(file.category, file.mimeType, 'w-10 h-10')}
                        <span className="text-[10px] uppercase font-mono text-slate-500 mt-2 font-bold">
                          {file.mimeType.split('/')[1] || file.category}
                        </span>
                      </div>
                    )}

                    {/* Category pill */}
                    <span className="absolute top-2 left-2 text-[10px] font-mono px-2 py-0.5 rounded-full bg-black/75 backdrop-blur-md text-slate-300 border border-slate-700/60">
                      {file.category}
                    </span>

                    {/* Quick overlay buttons */}
                    <div className="absolute top-2 right-2 flex items-center space-x-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button
                        type="button"
                        onClick={(e) => handleCopyCdnUrl(file, e)}
                        className="p-1.5 rounded-lg bg-black/80 hover:bg-amber-500 text-slate-200 hover:text-slate-950 transition-colors"
                        title="Copy Public CDN URL"
                      >
                        {isCopied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={(e) => handleDownloadFile(file, e)}
                        className="p-1.5 rounded-lg bg-black/80 hover:bg-slate-700 text-slate-200 transition-colors"
                        title="Download file"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Body Details */}
                  <div className="p-3 flex-1 flex flex-col justify-between space-y-2">
                    <div>
                      <h4 className="text-xs font-mono font-semibold text-slate-200 truncate group-hover:text-amber-400 transition-colors" title={file.name}>
                        {file.name}
                      </h4>
                      <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono mt-1">
                        <span>{formatBytes(file.sizeBytes)}</span>
                        <span>{file.lastModified.split(' ')[0]}</span>
                      </div>
                    </div>

                    {/* Action Bar */}
                    <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={(e) => handleCopyCdnUrl(file, e)}
                        className="flex-1 py-1 px-2 rounded-lg bg-slate-900 hover:bg-amber-500/10 hover:border-amber-500/30 border border-slate-800 text-[10px] font-mono font-medium text-slate-300 hover:text-amber-400 transition-colors flex items-center justify-center gap-1.5"
                      >
                        {isCopied ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-400" />
                            <span>Copied!</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3 text-amber-400" />
                            <span>Copy CDN</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={(e) => handleDeleteFile(file.id, file.name, e)}
                        className="p-1.5 rounded-lg bg-slate-900 hover:bg-red-500/20 text-slate-400 hover:text-red-400 border border-slate-800 transition-colors"
                        title="Delete file"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* View Mode: LIST VIEW */}
        {viewMode === 'list' && filteredFiles.length > 0 && (
          <div className="overflow-x-auto rounded-xl border border-slate-800">
            <table className="w-full text-left text-xs text-slate-300">
              <thead className="bg-[#080d16] text-[11px] font-mono text-slate-400 uppercase tracking-wider border-b border-slate-800">
                <tr>
                  <th className="py-3 px-4">Name</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Size</th>
                  <th className="py-3 px-4">Last Modified</th>
                  <th className="py-3 px-4">Public CDN URL</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80 bg-[#0c121e]/40">
                {filteredFiles.map((file) => {
                  const isCopied = copiedUrlId === file.id;

                  return (
                    <tr
                      key={file.id}
                      onClick={() => setActivePreviewFile(file)}
                      className="hover:bg-slate-900/60 transition-colors cursor-pointer group"
                    >
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          {renderCategoryIcon(file.category, file.mimeType, 'w-4 h-4 shrink-0')}
                          <span className="font-mono font-medium text-slate-200 group-hover:text-amber-400 transition-colors">
                            {file.name}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px] text-slate-400">
                        {file.mimeType}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-300">
                        {formatBytes(file.sizeBytes)}
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px] text-slate-400">
                        {file.lastModified}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[11px] text-cyan-400/90 truncate max-w-[220px]">
                            {file.cdnUrl}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={(e) => handleCopyCdnUrl(file, e)}
                            className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-amber-400 border border-slate-800 transition-colors"
                            title="Copy Public CDN URL"
                          >
                            {isCopied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                          </button>
                          <button
                            type="button"
                            onClick={(e) => handleDownloadFile(file, e)}
                            className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-800 transition-colors"
                            title="Download"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => handleDeleteFile(file.id, file.name, e)}
                            className="p-1.5 rounded-lg bg-slate-900 hover:bg-red-500/20 text-slate-400 hover:text-red-400 border border-slate-800 transition-colors"
                            title="Delete file"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 5. File Details / Inspector Modal */}
      {activePreviewFile && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in"
          onClick={() => setActivePreviewFile(null)}
        >
          <div
            className="bg-[#0c121e] border border-slate-800 rounded-2xl max-w-2xl w-full p-6 shadow-2xl space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800">
                  {renderCategoryIcon(activePreviewFile.category, activePreviewFile.mimeType, 'w-6 h-6')}
                </div>
                <div>
                  <h3 className="text-base font-bold text-white font-mono">{activePreviewFile.name}</h3>
                  <div className="flex items-center gap-2 text-xs text-slate-400 font-mono mt-0.5">
                    <span>Bucket: {activePreviewFile.bucket}</span>
                    <span>•</span>
                    <span>{formatBytes(activePreviewFile.sizeBytes)}</span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActivePreviewFile(null)}
                className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Preview Box */}
            <div className="rounded-xl bg-slate-950 border border-slate-800/80 p-4 max-h-64 flex items-center justify-center overflow-hidden">
              {activePreviewFile.thumbnailUrl && !activePreviewFile.mimeType.includes('svg') ? (
                <img
                  src={activePreviewFile.thumbnailUrl}
                  alt={activePreviewFile.name}
                  className="max-h-56 max-w-full rounded-lg object-contain shadow-lg"
                />
              ) : activePreviewFile.thumbnailUrl && activePreviewFile.mimeType.includes('svg') ? (
                <div
                  className="w-24 h-24 p-2 flex items-center justify-center"
                  dangerouslySetInnerHTML={{ __html: activePreviewFile.thumbnailUrl.replace('data:image/svg+xml;utf8,', '') }}
                />
              ) : (
                <div className="text-center py-8 space-y-2">
                  <File className="w-12 h-12 text-slate-600 mx-auto" />
                  <p className="text-xs text-slate-400">Binary or document preview rendered via Edge CDN</p>
                </div>
              )}
            </div>

            {/* Metadata Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-2.5 rounded-xl bg-[#080d16] border border-slate-800">
                <span className="text-[10px] text-slate-500 uppercase font-mono block">Content-Type</span>
                <span className="font-mono text-slate-300 font-medium truncate block">{activePreviewFile.mimeType}</span>
              </div>
              <div className="p-2.5 rounded-xl bg-[#080d16] border border-slate-800">
                <span className="text-[10px] text-slate-500 uppercase font-mono block">ETag</span>
                <span className="font-mono text-amber-400 font-medium truncate block">{activePreviewFile.etag}</span>
              </div>
              <div className="p-2.5 rounded-xl bg-[#080d16] border border-slate-800">
                <span className="text-[10px] text-slate-500 uppercase font-mono block">Last Modified</span>
                <span className="font-mono text-slate-300 font-medium block">{activePreviewFile.lastModified}</span>
              </div>
            </div>

            {/* CDN URL Box */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-mono text-slate-400 uppercase tracking-wider block">
                Public Cloudflare Edge CDN URL
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={activePreviewFile.cdnUrl}
                  className="flex-1 bg-[#080d16] border border-slate-800 rounded-lg px-3 py-2 text-xs font-mono text-cyan-300 select-all focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => handleCopyCdnUrl(activePreviewFile)}
                  className="px-3 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold transition-colors flex items-center gap-1.5"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copy
                </button>
              </div>
            </div>

            {/* Integration Snippet */}
            <div className="p-3 rounded-xl bg-[#080d16] border border-slate-800 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
                <span>Cloudflare Worker Binding:</span>
                <span className="text-amber-400">env.MY_BUCKET.get('{activePreviewFile.name}')</span>
              </div>
            </div>

            {/* Footer Buttons */}
            <div className="flex items-center justify-between pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => handleDeleteFile(activePreviewFile.id, activePreviewFile.name)}
                className="px-3 py-1.5 rounded-lg text-xs font-medium text-red-400 hover:bg-red-500/10 border border-red-500/30 transition-colors flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete Object
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleDownloadFile(activePreviewFile)}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 transition-colors flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download
                </button>
                <button
                  type="button"
                  onClick={() => setActivePreviewFile(null)}
                  className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-slate-700 hover:bg-slate-600 text-white"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default HubStorageR2Tab;
