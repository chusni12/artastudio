import React, { useState, useMemo } from 'react';
import {
  Users,
  UserCheck,
  Shield,
  Key,
  Mail,
  Search,
  Plus,
  MoreVertical,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Trash2,
  Ban,
  RefreshCw,
  X,
  ChevronDown,
  Filter,
  ExternalLink,
  Lock,
  UserPlus,
  Send,
  Activity,
  Check,
  ShieldAlert,
  Server,
  Layers,
} from 'lucide-react';

export type UserRole = 'Admin' | 'Editor' | 'Member';
export type UserStatus = 'Active' | 'Unconfirmed' | 'Banned';
export type AuthProviderType = 'Email' | 'Google' | 'GitHub';
export type AuthEngine = 'Supabase Auth' | 'Better-Auth' | 'Local SQLite';

export interface UserItem {
  id: string;
  name: string;
  email: string;
  avatar?: string;
  provider: AuthProviderType;
  role: UserRole;
  status: UserStatus;
  emailVerified: boolean;
  createdAt: string;
  lastSignInAt: string;
  sessionsCount: number;
}

const INITIAL_MOCK_USERS: UserItem[] = [
  {
    id: 'usr_01j98a7bcd1001',
    name: 'Lead Admin ArtaLoka',
    email: 'admin@artaloka.com',
    avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80',
    provider: 'Google',
    role: 'Admin',
    status: 'Active',
    emailVerified: true,
    createdAt: '15 Okt 2024',
    lastSignInAt: 'Baru saja',
    sessionsCount: 3,
  },
  {
    id: 'usr_01j98a7bcd1002',
    name: 'Dev Core Engineer',
    email: 'dev@artastudio.io',
    avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=100&auto=format&fit=crop&q=80',
    provider: 'GitHub',
    role: 'Admin',
    status: 'Active',
    emailVerified: true,
    createdAt: '01 Nov 2024',
    lastSignInAt: '15 menit lalu',
    sessionsCount: 2,
  },
  {
    id: 'usr_01j98a7bcd1003',
    name: 'Sarah Art Curator',
    email: 'sarah.art@artaloka.com',
    avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=100&auto=format&fit=crop&q=80',
    provider: 'Email',
    role: 'Editor',
    status: 'Active',
    emailVerified: true,
    createdAt: '12 Jan 2025',
    lastSignInAt: '2 jam lalu',
    sessionsCount: 1,
  },
  {
    id: 'usr_01j98a7bcd1004',
    name: 'Budi Santoso',
    email: 'budi.santoso@gmail.com',
    avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=100&auto=format&fit=crop&q=80',
    provider: 'Google',
    role: 'Editor',
    status: 'Active',
    emailVerified: true,
    createdAt: '04 Feb 2025',
    lastSignInAt: '1 hari lalu',
    sessionsCount: 1,
  },
  {
    id: 'usr_01j98a7bcd1005',
    name: 'Clara Design Specialist',
    email: 'clara.design@studio.id',
    avatar: 'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=100&auto=format&fit=crop&q=80',
    provider: 'GitHub',
    role: 'Member',
    status: 'Active',
    emailVerified: true,
    createdAt: '18 Feb 2025',
    lastSignInAt: '3 hari lalu',
    sessionsCount: 1,
  },
  {
    id: 'usr_01j98a7bcd1006',
    name: 'Guest External QA',
    email: 'guest.tester@domain.test',
    provider: 'Email',
    role: 'Member',
    status: 'Unconfirmed',
    emailVerified: false,
    createdAt: 'Kemarin, 14:20',
    lastSignInAt: 'Belum pernah',
    sessionsCount: 0,
  },
  {
    id: 'usr_01j98a7bcd1007',
    name: 'Spam Bot Trigger',
    email: 'spammer_bot@fakemail.io',
    provider: 'Email',
    role: 'Member',
    status: 'Banned',
    emailVerified: true,
    createdAt: '05 Jan 2025',
    lastSignInAt: '14 hari lalu',
    sessionsCount: 0,
  },
  {
    id: 'usr_01j98a7bcd1008',
    name: 'Community Lead',
    email: 'community.lead@artaloka.com',
    avatar: 'https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?w=100&auto=format&fit=crop&q=80',
    provider: 'Google',
    role: 'Editor',
    status: 'Active',
    emailVerified: true,
    createdAt: '20 Jan 2025',
    lastSignInAt: '5 jam lalu',
    sessionsCount: 2,
  },
];

export interface HubUsersAuthTabProps {
  projectName?: string;
  className?: string;
}

export const HubUsersAuthTab: React.FC<HubUsersAuthTabProps> = ({
  projectName = 'ArtaLoka Hub',
  className = '',
}) => {
  // State: Users & Filter
  const [users, setUsers] = useState<UserItem[]>(INITIAL_MOCK_USERS);
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'ALL' | UserRole>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | UserStatus>('ALL');
  const [authEngine, setAuthEngine] = useState<AuthEngine>('Supabase Auth');

  // State: Modals & Dropdowns
  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteRole, setInviteRole] = useState<UserRole>('Member');
  const [inviteProvider, setInviteProvider] = useState<AuthProviderType>('Email');

  const [activeMenuUserId, setActiveMenuUserId] = useState<string | null>(null);
  const [roleChangeUserId, setRoleChangeUserId] = useState<string | null>(null);
  const [deleteTargetUser, setDeleteTargetUser] = useState<UserItem | null>(null);

  // Toast / Feedback State
  const [toastMessage, setToastMessage] = useState<{ text: string; type: 'success' | 'info' | 'error' } | null>(null);

  const showToast = (text: string, type: 'success' | 'info' | 'error' = 'success') => {
    setToastMessage({ text, type });
    setTimeout(() => {
      setToastMessage((prev) => (prev?.text === text ? null : prev));
    }, 3500);
  };

  // Metrics calculation
  const totalUsers = users.length;
  const activeSessions24h = useMemo(() => {
    return users.reduce((acc, u) => (u.status === 'Active' ? acc + (u.sessionsCount || 1) : acc), 0);
  }, [users]);

  const verifiedPercent = useMemo(() => {
    if (totalUsers === 0) return 0;
    const verified = users.filter((u) => u.emailVerified).length;
    return Math.round((verified / totalUsers) * 100);
  }, [users, totalUsers]);

  // Filtered users list
  const filteredUsers = useMemo(() => {
    return users.filter((user) => {
      const matchSearch =
        searchQuery.trim() === '' ||
        user.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        user.email.toLowerCase().includes(searchQuery.toLowerCase());

      const matchRole = roleFilter === 'ALL' || user.role === roleFilter;
      const matchStatus = statusFilter === 'ALL' || user.status === statusFilter;

      return matchSearch && matchRole && matchStatus;
    });
  }, [users, searchQuery, roleFilter, statusFilter]);

  // Actions
  const handleInviteUser = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim() || !inviteEmail.includes('@')) {
      showToast('Masukkan alamat email yang valid!', 'error');
      return;
    }

    const newUser: UserItem = {
      id: `usr_${Date.now().toString(36)}`,
      name: inviteName.trim() || inviteEmail.split('@')[0],
      email: inviteEmail.trim(),
      provider: inviteProvider,
      role: inviteRole,
      status: 'Unconfirmed',
      emailVerified: false,
      createdAt: 'Baru saja',
      lastSignInAt: 'Belum pernah',
      sessionsCount: 0,
    };

    setUsers([newUser, ...users]);
    setIsInviteModalOpen(false);
    setInviteEmail('');
    setInviteName('');
    setInviteRole('Member');
    showToast(`Undangan berhasil dikirim ke ${newUser.email} (${newUser.role})!`, 'success');
  };

  const handleSendPasswordReset = (user: UserItem) => {
    setActiveMenuUserId(null);
    showToast(`Tautan reset password terkirim ke ${user.email}`, 'info');
  };

  const handleChangeRole = (userId: string, newRole: UserRole) => {
    setUsers((prev) =>
      prev.map((u) => (u.id === userId ? { ...u, role: newRole } : u))
    );
    setRoleChangeUserId(null);
    setActiveMenuUserId(null);
    const target = users.find((u) => u.id === userId);
    showToast(`Peran ${target?.email || 'pengguna'} berhasil diubah menjadi ${newRole}`, 'success');
  };

  const handleToggleBan = (user: UserItem) => {
    setActiveMenuUserId(null);
    const nextStatus: UserStatus = user.status === 'Banned' ? 'Active' : 'Banned';
    setUsers((prev) =>
      prev.map((u) => (u.id === user.id ? { ...u, status: nextStatus, sessionsCount: nextStatus === 'Banned' ? 0 : 1 } : u))
    );
    if (nextStatus === 'Banned') {
      showToast(`Pengguna ${user.email} dinonaktifkan (Banned)`, 'error');
    } else {
      showToast(`Pengguna ${user.email} diaktifkan kembali`, 'success');
    }
  };

  const handleDeleteUser = () => {
    if (!deleteTargetUser) return;
    setUsers((prev) => prev.filter((u) => u.id !== deleteTargetUser.id));
    showToast(`Akun ${deleteTargetUser.email} telah dihapus permanen`, 'info');
    setDeleteTargetUser(null);
    setActiveMenuUserId(null);
  };

  return (
    <div className={`space-y-6 text-slate-100 ${className}`}>
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-5 right-5 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl shadow-2xl border text-sm backdrop-blur-md transition-all animate-in fade-in slide-in-from-top-2 bg-slate-900/95 border-slate-700 text-slate-100">
          {toastMessage.type === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
          {toastMessage.type === 'info' && <Mail className="w-4 h-4 text-sky-400 shrink-0" />}
          {toastMessage.type === 'error' && <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />}
          <span className="font-medium">{toastMessage.text}</span>
          <button
            onClick={() => setToastMessage(null)}
            className="ml-2 text-slate-400 hover:text-slate-200"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Top Header & Context */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800/80 pb-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-400">
              <Users className="w-5 h-5" />
            </div>
            <h2 className="text-lg font-bold text-slate-100 tracking-tight">
              User Management & Authentication
            </h2>
            <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-800 text-amber-400 border border-slate-700">
              {projectName}
            </span>
          </div>
          <p className="text-slate-400 text-xs mt-1">
            Pantau akun terdaftar, hak akses peran (RBAC), penyedia login (OAuth/Credentials), dan kontrol sesi aktif.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {/* Provider selector switch */}
          <div className="flex items-center bg-slate-950 border border-slate-800 rounded-lg p-1 text-xs">
            <span className="text-slate-400 px-2 font-medium flex items-center gap-1.5">
              <Server className="w-3.5 h-3.5 text-amber-400" />
              Engine:
            </span>
            <select
              value={authEngine}
              onChange={(e) => {
                const next = e.target.value as AuthEngine;
                setAuthEngine(next);
                showToast(`Auth Engine beralih ke: ${next}`, 'info');
              }}
              className="bg-slate-900 text-slate-200 font-semibold px-2.5 py-1 rounded border border-slate-700/60 focus:outline-none focus:border-amber-500 cursor-pointer text-xs"
            >
              <option value="Supabase Auth">Supabase Auth (Cloud RLS)</option>
              <option value="Better-Auth">Better-Auth (Self-Hosted)</option>
              <option value="Local SQLite">Local SQLite / Lucia</option>
            </select>
          </div>

          <button
            onClick={() => setIsInviteModalOpen(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition-colors shadow-sm cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            <span>+ Invite User</span>
          </button>
        </div>
      </div>

      {/* 1. Top Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {/* Card 1: Total Registered Users */}
        <div className="p-4 rounded-xl border border-slate-800/80 bg-slate-900/40 relative overflow-hidden flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-medium">Total Registered Users</span>
            <div className="p-1.5 rounded-lg bg-sky-500/10 text-sky-400">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="text-2xl font-bold font-mono text-slate-100">{totalUsers}</div>
            <div className="text-[11px] text-slate-400 mt-1 flex items-center gap-1">
              <span className="text-emerald-400 font-medium">● Normal</span>
              <span>• Semua akun terdata</span>
            </div>
          </div>
        </div>

        {/* Card 2: Active Sessions (24h) */}
        <div className="p-4 rounded-xl border border-slate-800/80 bg-slate-900/40 relative overflow-hidden flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-medium">Active Sessions (24h)</span>
            <div className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-400">
              <Activity className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="text-2xl font-bold font-mono text-emerald-400">{activeSessions24h}</div>
            <div className="text-[11px] text-slate-400 mt-1 flex items-center gap-1">
              <span className="inline-block w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>Token JWT valid & aktif</span>
            </div>
          </div>
        </div>

        {/* Card 3: Verified Emails */}
        <div className="p-4 rounded-xl border border-slate-800/80 bg-slate-900/40 relative overflow-hidden flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-medium">Verified Emails</span>
            <div className="p-1.5 rounded-lg bg-purple-500/10 text-purple-400">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="text-2xl font-bold font-mono text-purple-300">{verifiedPercent}%</div>
            <div className="text-[11px] text-slate-400 mt-1">
              {users.filter((u) => u.emailVerified).length} dari {totalUsers} terverifikasi
            </div>
          </div>
        </div>

        {/* Card 4: Auth Engine Status */}
        <div className="p-4 rounded-xl border border-slate-800/80 bg-slate-900/40 relative overflow-hidden flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-medium">Auth Provider System</span>
            <div className="p-1.5 rounded-lg bg-amber-500/10 text-amber-400">
              <Lock className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="text-sm font-bold text-slate-100 truncate">{authEngine}</div>
            <div className="text-[11px] text-emerald-400 font-mono mt-1 flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
              <span>RLS Policies Enforced</span>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Interactive Users Table Section */}
      <div className="space-y-3">
        {/* Search & Filters Bar */}
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          {/* Search Bar */}
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Cari nama atau email pengguna..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-9 pr-8 py-2 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-amber-500"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Role & Status Filter Pills/Selectors */}
          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1 text-xs">
              <Filter className="w-3.5 h-3.5 text-slate-400" />
              <span className="text-slate-400 text-[11px]">Role:</span>
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value as any)}
                className="bg-transparent text-slate-200 focus:outline-none cursor-pointer font-medium text-xs"
              >
                <option value="ALL" className="bg-slate-900">Semua Peran</option>
                <option value="Admin" className="bg-slate-900">Admin</option>
                <option value="Editor" className="bg-slate-900">Editor</option>
                <option value="Member" className="bg-slate-900">Member</option>
              </select>
            </div>

            <div className="flex items-center gap-1.5 bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1 text-xs">
              <span className="text-slate-400 text-[11px]">Status:</span>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as any)}
                className="bg-transparent text-slate-200 focus:outline-none cursor-pointer font-medium text-xs"
              >
                <option value="ALL" className="bg-slate-900">Semua Status</option>
                <option value="Active" className="bg-slate-900">Active</option>
                <option value="Unconfirmed" className="bg-slate-900">Unconfirmed</option>
                <option value="Banned" className="bg-slate-900">Banned</option>
              </select>
            </div>

            {(searchQuery || roleFilter !== 'ALL' || statusFilter !== 'ALL') && (
              <button
                onClick={() => {
                  setSearchQuery('');
                  setRoleFilter('ALL');
                  setStatusFilter('ALL');
                }}
                className="text-[11px] text-amber-400 hover:text-amber-300 underline px-1 cursor-pointer"
              >
                Reset Filter
              </button>
            )}
          </div>
        </div>

        {/* Results Counter */}
        <div className="flex items-center justify-between text-xs text-slate-400 px-1">
          <span>
            Menampilkan <strong className="text-slate-200 font-mono">{filteredUsers.length}</strong> dari{' '}
            <span className="font-mono">{totalUsers}</span> pengguna
          </span>
          <span className="text-[11px] text-slate-500 font-mono">
            Provider: {authEngine}
          </span>
        </div>

        {/* Table Container */}
        <div className="rounded-xl border border-slate-800 bg-slate-950/60 overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-800 bg-slate-900/60 text-slate-400 font-semibold uppercase tracking-wider text-[10px]">
                  <th className="py-3 px-4">User</th>
                  <th className="py-3 px-3">Provider</th>
                  <th className="py-3 px-3">Role</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3">Created At</th>
                  <th className="py-3 px-3">Last Sign In</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-850">
                {filteredUsers.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-400">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <Users className="w-8 h-8 text-slate-600 stroke-1" />
                        <p className="font-medium text-slate-300">Tidak ada pengguna yang cocok</p>
                        <p className="text-xs text-slate-500">Coba ganti kata kunci pencarian atau reset filter peran/status.</p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredUsers.map((user) => (
                    <tr
                      key={user.id}
                      className="hover:bg-slate-900/40 transition-colors group"
                    >
                      {/* Column 1: User (Avatar + Name + Email) */}
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          {user.avatar ? (
                            <img
                              src={user.avatar}
                              alt={user.name}
                              className="w-8 h-8 rounded-full object-cover ring-1 ring-slate-700 shrink-0"
                            />
                          ) : (
                            <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-amber-600 to-indigo-600 flex items-center justify-center text-white font-bold text-xs ring-1 ring-slate-700 shrink-0">
                              {user.name.charAt(0).toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-200 truncate flex items-center gap-1.5">
                              <span>{user.name}</span>
                              {user.emailVerified ? (
                                <span title="Email terverifikasi" className="inline-flex">
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                                </span>
                              ) : (
                                <span title="Belum verifikasi email" className="inline-flex">
                                  <AlertCircle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-400 font-mono truncate">
                              {user.email}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Column 2: Provider */}
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-1.5">
                          {user.provider === 'Google' && (
                            <span className="flex items-center gap-1 text-[11px] font-medium text-slate-300 bg-slate-900 border border-slate-800 px-2 py-0.5 rounded">
                              <svg className="w-3 h-3 text-red-400" viewBox="0 0 24 24" fill="currentColor">
                                <path d="M12.48 10.92v3.28h7.84c-.24 1.84-.853 3.187-1.787 4.133-1.147 1.147-2.933 2.4-6.053 2.4-4.827 0-8.6-3.893-8.6-8.72s3.773-8.72 8.6-8.72c2.6 0 4.507 1.027 5.907 2.347l2.307-2.307C18.747 1.44 16.133 0 12.48 0 5.867 0 .307 5.387.307 12s5.56 12 12.173 12c3.573 0 6.267-1.173 8.373-3.36 2.16-2.16 2.84-5.213 2.84-7.667 0-.76-.053-1.467-.173-2.053H12.48z" />
                              </svg>
                              Google
                            </span>
                          )}
                          {user.provider === 'GitHub' && (
                            <span className="flex items-center gap-1 text-[11px] font-medium text-slate-300 bg-slate-900 border border-slate-800 px-2 py-0.5 rounded">
                              <svg className="w-3 h-3 text-slate-200" viewBox="0 0 24 24" fill="currentColor">
                                <path
                                  fillRule="evenodd"
                                  clipRule="evenodd"
                                  d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"
                                />
                              </svg>
                              GitHub
                            </span>
                          )}
                          {user.provider === 'Email' && (
                            <span className="flex items-center gap-1 text-[11px] font-medium text-slate-300 bg-slate-900 border border-slate-800 px-2 py-0.5 rounded">
                              <Mail className="w-3 h-3 text-sky-400" />
                              Email
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Column 3: Role */}
                      <td className="py-3 px-3">
                        {user.role === 'Admin' && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-purple-500/10 text-purple-300 border border-purple-500/30">
                            <Shield className="w-3 h-3 text-purple-400" />
                            Admin
                          </span>
                        )}
                        {user.role === 'Editor' && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-sky-500/10 text-sky-300 border border-sky-500/30">
                            <Layers className="w-3 h-3 text-sky-400" />
                            Editor
                          </span>
                        )}
                        {user.role === 'Member' && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
                            Member
                          </span>
                        )}
                      </td>

                      {/* Column 4: Status */}
                      <td className="py-3 px-3">
                        {user.status === 'Active' && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                            Active
                          </span>
                        )}
                        {user.status === 'Unconfirmed' && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/30">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                            Unconfirmed
                          </span>
                        )}
                        {user.status === 'Banned' && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-400 border border-rose-500/30">
                            <span className="w-1.5 h-1.5 rounded-full bg-rose-400" />
                            Banned
                          </span>
                        )}
                      </td>

                      {/* Column 5: Created At */}
                      <td className="py-3 px-3 text-slate-400 font-mono text-[11px]">
                        {user.createdAt}
                      </td>

                      {/* Column 6: Last Sign In */}
                      <td className="py-3 px-3 text-slate-300 text-[11px]">
                        {user.lastSignInAt}
                      </td>

                      {/* Column 7: Actions Dropdown */}
                      <td className="py-3 px-4 text-right relative">
                        <div className="relative inline-block text-left">
                          <button
                            type="button"
                            onClick={() => {
                              setActiveMenuUserId(activeMenuUserId === user.id ? null : user.id);
                              setRoleChangeUserId(null);
                            }}
                            className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
                            aria-label="Aksi Pengguna"
                          >
                            <MoreVertical className="w-4 h-4" />
                          </button>

                          {/* Dropdown Menu */}
                          {activeMenuUserId === user.id && (
                            <div className="absolute right-0 top-full mt-1 w-52 bg-slate-900 border border-slate-700/80 rounded-xl shadow-2xl py-1 z-30 text-xs animate-in fade-in zoom-in-95">
                              {/* 1. Send Password Reset */}
                              <button
                                onClick={() => handleSendPasswordReset(user)}
                                className="w-full text-left px-3.5 py-2 hover:bg-slate-800 text-slate-300 hover:text-slate-100 flex items-center gap-2 cursor-pointer transition-colors"
                              >
                                <Key className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                                <span>Kirim Reset Password</span>
                              </button>

                              {/* 2. Change Role Submenu / Trigger */}
                              <div className="border-t border-slate-800 my-1" />
                              <div className="px-3.5 py-1 text-[10px] font-semibold text-slate-500 uppercase tracking-wider">
                                Ubah Hak Akses (Role)
                              </div>

                              <div className="grid grid-cols-3 gap-1 px-2 py-1">
                                {(['Admin', 'Editor', 'Member'] as UserRole[]).map((r) => (
                                  <button
                                    key={r}
                                    onClick={() => handleChangeRole(user.id, r)}
                                    className={`px-1.5 py-1 text-[10px] rounded text-center font-semibold cursor-pointer transition-colors ${
                                      user.role === r
                                        ? 'bg-amber-500 text-slate-950'
                                        : 'bg-slate-800 hover:bg-slate-750 text-slate-300'
                                    }`}
                                  >
                                    {r}
                                  </button>
                                ))}
                              </div>

                              {/* 3. Ban / Unban */}
                              <div className="border-t border-slate-800 my-1" />
                              <button
                                onClick={() => handleToggleBan(user)}
                                className="w-full text-left px-3.5 py-2 hover:bg-slate-800 text-amber-300 hover:text-amber-200 flex items-center gap-2 cursor-pointer transition-colors"
                              >
                                <Ban className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                                <span>{user.status === 'Banned' ? 'Aktifkan Kembali (Unban)' : 'Nonaktifkan (Ban User)'}</span>
                              </button>

                              {/* 4. Delete Account */}
                              <button
                                onClick={() => {
                                  setActiveMenuUserId(null);
                                  setDeleteTargetUser(user);
                                }}
                                className="w-full text-left px-3.5 py-2 hover:bg-rose-500/10 text-rose-400 hover:text-rose-300 flex items-center gap-2 cursor-pointer transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                                <span>Hapus Akun</span>
                              </button>
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* 3. Modal: Invite User */}
      {isInviteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs animate-in fade-in">
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden p-6 space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-lg bg-amber-500/10 text-amber-400">
                  <UserPlus className="w-4 h-4" />
                </div>
                <h3 className="font-bold text-slate-100 text-sm">Undang Pengguna Baru</h3>
              </div>
              <button
                onClick={() => setIsInviteModalOpen(false)}
                className="text-slate-400 hover:text-slate-200 p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleInviteUser} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Alamat Email <span className="text-amber-400">*</span>
                </label>
                <input
                  type="email"
                  required
                  placeholder="rekan@perusahaan.com"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Nama Lengkap (Opsional)
                </label>
                <input
                  type="text"
                  placeholder="Misal: Alex Wicaksono"
                  value={inviteName}
                  onChange={(e) => setInviteName(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Hak Akses (Role Selector)
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(['Member', 'Editor', 'Admin'] as UserRole[]).map((role) => (
                    <button
                      key={role}
                      type="button"
                      onClick={() => setInviteRole(role)}
                      className={`p-2.5 rounded-lg border text-xs font-semibold flex flex-col items-center gap-1 transition-all cursor-pointer ${
                        inviteRole === role
                          ? 'border-amber-500 bg-amber-500/10 text-amber-300'
                          : 'border-slate-800 bg-slate-950 text-slate-400 hover:border-slate-700'
                      }`}
                    >
                      <span>{role}</span>
                      <span className="text-[9px] font-normal text-slate-500">
                        {role === 'Admin' ? 'Akses Penuh' : role === 'Editor' ? 'Kelola Konten' : 'Lihat Saja'}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Metode Autentikasi Undangan
                </label>
                <div className="flex gap-2">
                  {(['Email', 'Google', 'GitHub'] as AuthProviderType[]).map((prov) => (
                    <button
                      key={prov}
                      type="button"
                      onClick={() => setInviteProvider(prov)}
                      className={`flex-1 py-1.5 px-2 rounded-lg border text-xs font-medium transition-all cursor-pointer ${
                        inviteProvider === prov
                          ? 'border-slate-600 bg-slate-800 text-slate-100'
                          : 'border-slate-800/80 bg-slate-950/60 text-slate-400'
                      }`}
                    >
                      {prov}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-800/80 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsInviteModalOpen(false)}
                  className="px-4 py-2 rounded-lg text-xs font-medium text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Kirim Undangan</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 4. Modal: Delete User Confirmation */}
      {deleteTargetUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs animate-in fade-in">
          <div className="w-full max-w-sm bg-slate-900 border border-rose-900/40 rounded-2xl shadow-2xl p-6 space-y-4">
            <div className="flex items-center gap-2.5 text-rose-400">
              <ShieldAlert className="w-5 h-5" />
              <h3 className="font-bold text-sm text-slate-100">Hapus Akun Pengguna</h3>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Apakah Anda yakin ingin menghapus akun{' '}
              <strong className="text-white font-mono">{deleteTargetUser.email}</strong>? Tindakan ini akan mencabut seluruh token sesi dan menghapus profil pengguna secara permanen.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTargetUser(null)}
                className="px-3.5 py-1.5 rounded-lg text-xs font-medium text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleDeleteUser}
                className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs transition-colors cursor-pointer shadow-sm"
              >
                Hapus Akun
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default HubUsersAuthTab;
