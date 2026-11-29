import React, { useState, useMemo } from 'react';
import {
  Globe,
  Zap,
  Activity,
  Server,
  Terminal,
  Code2,
  Play,
  Copy,
  Check,
  Clock,
  CheckCircle2,
  AlertCircle,
  Search,
  Plus,
  Trash2,
  X,
  ExternalLink,
  ChevronRight,
  ChevronDown,
  Layers,
  Cpu,
  RefreshCw,
  Send,
} from 'lucide-react';

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE';

export interface EdgeEndpoint {
  id: string;
  name: string;
  method: HttpMethod;
  route: string;
  runtime: 'Cloudflare V8 Isolates' | 'Node.js Edge';
  description: string;
  lastExecuted: string;
  status: '200 OK' | '0 Errors' | 'Active';
  avgLatency: string;
  invocations24h: string;
  defaultHeaders: Array<{ key: string; value: string; enabled: boolean }>;
  defaultParams: Array<{ key: string; value: string; enabled: boolean }>;
  defaultBody: string;
  mockResponse: {
    status: number;
    statusText: string;
    headers: Record<string, string>;
    data: any;
  };
}

const DEFAULT_ENDPOINTS: EdgeEndpoint[] = [
  {
    id: 'midtrans-webhook',
    name: 'Midtrans Payment Callback',
    method: 'POST',
    route: '/api/payment/midtrans',
    runtime: 'Cloudflare V8 Isolates',
    description: 'High-security webhook verifying SHA512 signatures and executing order fulfillment on edge.',
    lastExecuted: '2 min ago',
    status: '200 OK',
    avgLatency: '14ms',
    invocations24h: '18,420',
    defaultHeaders: [
      { key: 'Content-Type', value: 'application/json', enabled: true },
      { key: 'X-Midtrans-Signature', value: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855', enabled: true },
      { key: 'User-Agent', value: 'Midtrans-Edge-Relay/2.0', enabled: true },
    ],
    defaultParams: [],
    defaultBody: JSON.stringify(
      {
        order_id: 'ARTA-INV-2026-98124',
        transaction_status: 'settlement',
        gross_amount: '350000.00',
        payment_type: 'qris',
        transaction_time: '2026-03-31 09:14:22',
        signature_key: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
      },
      null,
      2
    ),
    mockResponse: {
      status: 200,
      statusText: 'OK',
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'cf-ray': '87c2f0a1b8994e12-SIN',
        'cf-cache-status': 'DYNAMIC',
        'server-timing': 'edge;dur=14',
      },
      data: {
        success: true,
        orderId: 'ARTA-INV-2026-98124',
        paymentStatus: 'settlement',
        fulfillmentStatus: 'PROVISIONED',
        verifiedAt: new Date().toISOString(),
        edgeRegion: 'SIN (Singapore - Equinix SG1)',
      },
    },
  },
  {
    id: 'chat-stream',
    name: 'LLM Streaming Assistant API',
    method: 'POST',
    route: '/api/chat/stream',
    runtime: 'Node.js Edge',
    description: 'Low-latency Server-Sent Events (SSE) edge proxy with token streaming and backpressure handling.',
    lastExecuted: '12 sec ago',
    status: '200 OK',
    avgLatency: '19ms',
    invocations24h: '64,120',
    defaultHeaders: [
      { key: 'Content-Type', value: 'application/json', enabled: true },
      { key: 'Authorization', value: 'Bearer art_live_sec_9934182f0c', enabled: true },
    ],
    defaultParams: [
      { key: 'stream', value: 'true', enabled: true },
    ],
    defaultBody: JSON.stringify(
      {
        model: 'gemini-1.5-pro',
        stream: true,
        temperature: 0.7,
        messages: [
          { role: 'system', content: 'You are ArtaStudio Edge Assistant.' },
          { role: 'user', content: 'Generate canvas responsive schema in TypeScript.' },
        ],
      },
      null,
      2
    ),
    mockResponse: {
      status: 200,
      statusText: 'OK',
      headers: {
        'content-type': 'text/event-stream; charset=utf-8',
        'transfer-encoding': 'chunked',
        'cf-ray': '87c2f1b4a0984e12-CGK',
        'server-timing': 'ttfb;dur=19',
      },
      data: {
        stream: 'ACTIVE',
        firstTokenLatencyMs: 19,
        modelUsed: 'gemini-1.5-pro',
        streamStatus: 'COMPLETED',
        chunksEmitted: 42,
      },
    },
  },
  {
    id: 'auth-callback',
    name: 'OAuth2 Edge State & Session Exchange',
    method: 'GET',
    route: '/api/auth/callback',
    runtime: 'Cloudflare V8 Isolates',
    description: 'Validates PKCE state verifier, exchanges identity provider grant, and issues HTTP-only JWT cookies.',
    lastExecuted: '4 min ago',
    status: '200 OK',
    avgLatency: '16ms',
    invocations24h: '9,840',
    defaultHeaders: [
      { key: 'Accept', value: 'application/json', enabled: true },
    ],
    defaultParams: [
      { key: 'code', value: 'oauth2_grant_4b98c21f90a', enabled: true },
      { key: 'state', value: 'csrf_nonce_9831aef7102c', enabled: true },
      { key: 'provider', value: 'google', enabled: true },
    ],
    defaultBody: '',
    mockResponse: {
      status: 200,
      statusText: 'OK',
      headers: {
        'content-type': 'application/json',
        'set-cookie': '__Host-arta_jwt=eyJhbGciOi...; Secure; HttpOnly; SameSite=Lax; Path=/',
        'cf-ray': '87c2f214cc774e12-KUL',
      },
      data: {
        authenticated: true,
        userId: 'usr_artaloka_8819',
        email: 'developer@artaloka.id',
        role: 'studio_lead',
        expiresIn: 604800,
      },
    },
  },
  {
    id: 'storage-sign',
    name: 'Pre-Signed Direct Upload Signer',
    method: 'POST',
    route: '/api/storage/sign',
    runtime: 'Cloudflare V8 Isolates',
    description: 'Calculates HMAC-SHA256 signatures for direct S3 / Cloudflare R2 browser uploads.',
    lastExecuted: '8 min ago',
    status: '200 OK',
    avgLatency: '11ms',
    invocations24h: '31,500',
    defaultHeaders: [
      { key: 'Content-Type', value: 'application/json', enabled: true },
      { key: 'Authorization', value: 'Bearer art_live_sec_9934182f0c', enabled: true },
    ],
    defaultParams: [],
    defaultBody: JSON.stringify(
      {
        fileName: 'project-asset-canvas-3d.glb',
        fileType: 'model/gltf-binary',
        fileSizeBytes: 4194304,
        bucket: 'artastudio-cdn-production',
      },
      null,
      2
    ),
    mockResponse: {
      status: 200,
      statusText: 'OK',
      headers: {
        'content-type': 'application/json',
        'cf-ray': '87c2f30999aa4e12-SIN',
      },
      data: {
        uploadUrl: 'https://cdn.artaloka.id/artastudio-cdn-production/uploads/project-asset-canvas-3d.glb?X-Amz-Signature=89c3ab71f2...',
        key: 'uploads/2026/03/project-asset-canvas-3d.glb',
        expiresSeconds: 900,
        headersRequired: {
          'Content-Type': 'model/gltf-binary',
        },
      },
    },
  },
  {
    id: 'health-check',
    name: 'Global Edge Health & POP Proximity',
    method: 'GET',
    route: '/api/health',
    runtime: 'Cloudflare V8 Isolates',
    description: 'Lightweight zero-allocation heartbeat endpoint returning datacenter colo and latency telemetry.',
    lastExecuted: '18 sec ago',
    status: '200 OK',
    avgLatency: '9ms',
    invocations24h: '188,400',
    defaultHeaders: [
      { key: 'Accept', value: 'application/json', enabled: true },
    ],
    defaultParams: [
      { key: 'verbose', value: '1', enabled: true },
    ],
    defaultBody: '',
    mockResponse: {
      status: 200,
      statusText: 'OK',
      headers: {
        'content-type': 'application/json',
        'cf-ray': '87c2f442bda14e12-CGK',
        'cache-control': 'no-store, max-age=0',
      },
      data: {
        status: 'UP',
        edgeRuntime: 'Cloudflare V8 Isolates (Workers)',
        datacenter: 'CGK - Soekarno Hatta PoP',
        ipCountry: 'ID',
        protocol: 'HTTP/3 (QUIC)',
        timestamp: Date.now(),
      },
    },
  },
  {
    id: 'cache-purge',
    name: 'Cache Key & Asset Invalidation',
    method: 'DELETE',
    route: '/api/cache/purge',
    runtime: 'Node.js Edge',
    description: 'Instant edge-wide cache tag and route cache invalidation across 280+ Cloudflare POPs.',
    lastExecuted: '42 min ago',
    status: '200 OK',
    avgLatency: '24ms',
    invocations24h: '3,210',
    defaultHeaders: [
      { key: 'Content-Type', value: 'application/json', enabled: true },
      { key: 'X-Purge-Key', value: 'edge_purge_superadmin_auth_9091', enabled: true },
    ],
    defaultParams: [],
    defaultBody: JSON.stringify(
      {
        tags: ['project-static', 'thumbnail-cache'],
        urls: ['/assets/main.bundle.js', '/brand/artaloka-badge.svg'],
      },
      null,
      2
    ),
    mockResponse: {
      status: 200,
      statusText: 'OK',
      headers: {
        'content-type': 'application/json',
        'cf-ray': '87c2f550fe884e12-NRT',
      },
      data: {
        purged: true,
        recordsInvalidated: 2,
        estimatedPropagationMs: 140,
        networkColosUpdated: 284,
      },
    },
  },
];

interface HubEdgeFunctionsTabProps {
  projectName?: string;
  className?: string;
  baseUrl?: string;
}

export const HubEdgeFunctionsTab: React.FC<HubEdgeFunctionsTabProps> = ({
  projectName = 'ArtaStudio Edge Cloud',
  className = '',
  baseUrl = 'https://edge.artaloka.id',
}) => {
  const [endpoints] = useState<EdgeEndpoint[]>(DEFAULT_ENDPOINTS);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedMethodFilter, setSelectedMethodFilter] = useState<'ALL' | HttpMethod>('ALL');
  
  // Playground Drawer State
  const [selectedEndpoint, setSelectedEndpoint] = useState<EdgeEndpoint | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeDrawerTab, setActiveDrawerTab] = useState<'tester' | 'snippets'>('tester');
  const [activeSnippetLang, setActiveSnippetLang] = useState<'curl' | 'javascript' | 'typescript'>('curl');

  // Request form state
  const [headers, setHeaders] = useState<Array<{ key: string; value: string; enabled: boolean }>>([]);
  const [queryParams, setQueryParams] = useState<Array<{ key: string; value: string; enabled: boolean }>>([]);
  const [bodyText, setBodyText] = useState<string>('');
  const [isSending, setIsSending] = useState(false);
  const [responseResult, setResponseResult] = useState<{
    status: number;
    statusText: string;
    durationMs: number;
    headers: Record<string, string>;
    data: any;
    timestamp: string;
  } | null>(null);

  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleCopy = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const openEndpointTester = (endpoint: EdgeEndpoint, tab: 'tester' | 'snippets' = 'tester') => {
    setSelectedEndpoint(endpoint);
    setHeaders(endpoint.defaultHeaders ? [...endpoint.defaultHeaders] : []);
    setQueryParams(endpoint.defaultParams ? [...endpoint.defaultParams] : []);
    setBodyText(endpoint.defaultBody || '');
    setResponseResult(null);
    setActiveDrawerTab(tab);
    setDrawerOpen(true);
  };

  const handleAddHeader = () => {
    setHeaders([...headers, { key: '', value: '', enabled: true }]);
  };

  const handleRemoveHeader = (index: number) => {
    setHeaders(headers.filter((_, idx) => idx !== index));
  };

  const handleHeaderChange = (index: number, field: 'key' | 'value' | 'enabled', val: any) => {
    const updated = [...headers];
    updated[index] = { ...updated[index], [field]: val };
    setHeaders(updated);
  };

  const handleAddParam = () => {
    setQueryParams([...queryParams, { key: '', value: '', enabled: true }]);
  };

  const handleRemoveParam = (index: number) => {
    setQueryParams(queryParams.filter((_, idx) => idx !== index));
  };

  const handleParamChange = (index: number, field: 'key' | 'value' | 'enabled', val: any) => {
    const updated = [...queryParams];
    updated[index] = { ...updated[index], [field]: val };
    setQueryParams(updated);
  };

  const handleSendRequest = async () => {
    if (!selectedEndpoint) return;
    setIsSending(true);

    const startTime = performance.now();
    
    // Simulate real edge network flight
    await new Promise((res) => setTimeout(res, 280 + Math.floor(Math.random() * 120)));

    const duration = Math.round(performance.now() - startTime);

    setResponseResult({
      status: selectedEndpoint.mockResponse.status,
      statusText: selectedEndpoint.mockResponse.statusText,
      durationMs: duration,
      headers: {
        ...selectedEndpoint.mockResponse.headers,
        'x-powered-by': selectedEndpoint.runtime,
        'date': new Date().toUTCString(),
      },
      data: selectedEndpoint.mockResponse.data,
      timestamp: new Date().toLocaleTimeString(),
    });

    setIsSending(false);
  };

  // Filtered Endpoints
  const filteredEndpoints = useMemo(() => {
    return endpoints.filter((ep) => {
      const matchesSearch =
        ep.route.toLowerCase().includes(searchQuery.toLowerCase()) ||
        ep.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        ep.description.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesMethod = selectedMethodFilter === 'ALL' || ep.method === selectedMethodFilter;
      return matchesSearch && matchesMethod;
    });
  }, [endpoints, searchQuery, selectedMethodFilter]);

  // Method badge styling helper
  const getMethodBadgeClass = (method: HttpMethod) => {
    switch (method) {
      case 'GET':
        return 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30';
      case 'POST':
        return 'bg-amber-500/10 text-amber-400 border-amber-500/30';
      case 'PUT':
        return 'bg-blue-500/10 text-blue-400 border-blue-500/30';
      case 'DELETE':
        return 'bg-rose-500/10 text-rose-400 border-rose-500/30';
      default:
        return 'bg-slate-500/10 text-slate-300 border-slate-500/30';
    }
  };

  // Generate Snippets
  const generateSnippets = () => {
    if (!selectedEndpoint) return { curl: '', js: '', ts: '' };

    const activeParams = queryParams
      .filter((p) => p.enabled && p.key.trim() !== '')
      .map((p) => `${encodeURIComponent(p.key)}=${encodeURIComponent(p.value)}`)
      .join('&');
    
    const queryPart = activeParams ? `?${activeParams}` : '';
    const fullUrl = `${baseUrl}${selectedEndpoint.route}${queryPart}`;

    const activeHeaders = headers.filter((h) => h.enabled && h.key.trim() !== '');
    const hasBody = ['POST', 'PUT'].includes(selectedEndpoint.method) && bodyText.trim().length > 0;

    // 1. cURL
    let curlLines = [`curl -X ${selectedEndpoint.method} "${fullUrl}"`];
    activeHeaders.forEach((h) => {
      curlLines.push(`  -H "${h.key}: ${h.value}"`);
    });
    if (hasBody) {
      const sanitizedBody = bodyText.replace(/\n/g, ' ').replace(/"/g, '\\"');
      curlLines.push(`  -d "${sanitizedBody}"`);
    }
    const curl = curlLines.join(' \\\n');

    // 2. JavaScript fetch
    const headersObj: Record<string, string> = {};
    activeHeaders.forEach((h) => {
      headersObj[h.key] = h.value;
    });

    const jsCode = `// Fetch via Edge Worker
const response = await fetch("${fullUrl}", {
  method: "${selectedEndpoint.method}",
  headers: ${JSON.stringify(headersObj, null, 4)},${hasBody ? `\n  body: JSON.stringify(${bodyText}),` : ''}
});

const data = await response.json();
console.log("Edge response:", data);`;

    // 3. TypeScript SDK
    const tsCode = `import { ArtaEdgeClient } from '@artastudio/edge-sdk';

const edge = new ArtaEdgeClient({
  baseUrl: "${baseUrl}",
  apiKey: process.env.ARTA_EDGE_API_KEY,
});

interface EdgeResponse {
  [key: string]: any;
}

async function run() {
  const result = await edge.request<EdgeResponse>({
    path: "${selectedEndpoint.route}",
    method: "${selectedEndpoint.method}",${activeParams ? `\n    query: { ${queryParams.filter((p) => p.enabled).map((p) => `"${p.key}": "${p.value}"`).join(', ')} },` : ''}${hasBody ? `\n    body: ${bodyText.replace(/\n/g, '\n    ')},` : ''}
  });

  console.log("Response:", result);
}

run().catch(console.error);`;

    return { curl, js: jsCode, ts: tsCode };
  };

  const snippets = generateSnippets();

  return (
    <div className={`space-y-6 text-slate-100 ${className}`}>
      {/* 1. HEADER STATS */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-800 pb-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="p-1.5 rounded-lg bg-amber-500/10 text-amber-400 border border-amber-500/20">
                <Zap className="w-5 h-5" />
              </span>
              <h2 className="text-lg font-bold tracking-tight text-white flex items-center gap-2">
                Cloudflare Workers & Edge Functions
              </h2>
              <span className="text-[11px] font-mono font-medium px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                Live on Edge
              </span>
            </div>
            <p className="text-slate-400 text-xs mt-1">
              Manajemen serverless endpoints ultra-cepat terisolasi V8 yang terdistribusi otomatis di seluruh Cloudflare Edge PoP.
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs font-mono text-slate-400 bg-slate-900/80 px-3 py-1.5 rounded-lg border border-slate-800">
            <Globe className="w-4 h-4 text-emerald-400" />
            <span>Region:</span>
            <span className="text-slate-200 font-semibold">Global Anycast (280+ cities)</span>
          </div>
        </div>

        {/* 4 Stat Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {/* Stat 1: Total Functions */}
          <div className="p-3.5 rounded-xl border border-slate-800 bg-slate-900/60 hover:border-slate-700 transition-colors">
            <div className="flex items-center justify-between text-slate-400 mb-1">
              <span className="text-[11px] font-medium uppercase tracking-wider">Total Endpoints</span>
              <Cpu className="w-4 h-4 text-amber-400" />
            </div>
            <div className="text-2xl font-bold font-mono text-white">6 endpoints</div>
            <div className="text-[11px] text-emerald-400 font-mono mt-1 flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 inline" /> 100% Deployed & Active
            </div>
          </div>

          {/* Stat 2: Average Latency */}
          <div className="p-3.5 rounded-xl border border-slate-800 bg-slate-900/60 hover:border-slate-700 transition-colors">
            <div className="flex items-center justify-between text-slate-400 mb-1">
              <span className="text-[11px] font-medium uppercase tracking-wider">Average Latency</span>
              <Activity className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="text-2xl font-bold font-mono text-emerald-400">18ms</div>
            <div className="text-[11px] text-slate-400 font-mono mt-1 flex items-center gap-1">
              <span>Sub-20ms Edge cold-start</span>
            </div>
          </div>

          {/* Stat 3: Invocations (24h) */}
          <div className="p-3.5 rounded-xl border border-slate-800 bg-slate-900/60 hover:border-slate-700 transition-colors">
            <div className="flex items-center justify-between text-slate-400 mb-1">
              <span className="text-[11px] font-medium uppercase tracking-wider">Invocations (24h)</span>
              <Layers className="w-4 h-4 text-blue-400" />
            </div>
            <div className="text-2xl font-bold font-mono text-white">314.9k</div>
            <div className="text-[11px] text-emerald-400 font-mono mt-1 flex items-center gap-1">
              <span>↑ 14.2% vs yesterday</span>
            </div>
          </div>

          {/* Stat 4: Global Status */}
          <div className="p-3.5 rounded-xl border border-slate-800 bg-slate-900/60 hover:border-slate-700 transition-colors">
            <div className="flex items-center justify-between text-slate-400 mb-1">
              <span className="text-[11px] font-medium uppercase tracking-wider">Edge Status</span>
              <Server className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="text-xl font-bold font-mono text-white flex items-center gap-1.5 mt-0.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
              Active
            </div>
            <div className="text-[11px] text-slate-400 font-mono mt-1 truncate">
              Global Edge (280+ cities)
            </div>
          </div>
        </div>
      </div>

      {/* 2. FUNCTIONS & ENDPOINTS LIST CONTROLS */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          {/* Search bar */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Cari route endpoint (misal /api/payment, midtrans, stream)..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-slate-900/70 border border-slate-800 focus:border-amber-500 rounded-lg pl-9 pr-4 py-2 text-xs font-mono text-slate-200 placeholder-slate-500 focus:outline-none transition-colors"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Method Filter Buttons */}
          <div className="flex items-center gap-1 bg-slate-900/70 p-1 rounded-lg border border-slate-800 text-xs font-mono">
            {(['ALL', 'GET', 'POST', 'PUT', 'DELETE'] as const).map((method) => (
              <button
                key={method}
                onClick={() => setSelectedMethodFilter(method)}
                className={`px-2.5 py-1 rounded transition-colors text-[11px] font-bold ${
                  selectedMethodFilter === method
                    ? 'bg-amber-500 text-slate-950 font-extrabold shadow-sm'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
                }`}
              >
                {method}
              </button>
            ))}
          </div>
        </div>

        {/* Endpoints List */}
        <div className="space-y-2.5">
          {filteredEndpoints.length === 0 ? (
            <div className="text-center py-12 border border-dashed border-slate-800 rounded-xl bg-slate-900/30 text-slate-400 text-xs">
              Tidak ada endpoint yang cocok dengan filter pencarian &quot;{searchQuery}&quot;.
            </div>
          ) : (
            filteredEndpoints.map((endpoint) => (
              <div
                key={endpoint.id}
                className="group p-4 rounded-xl border border-slate-800 bg-slate-900/50 hover:bg-slate-900/80 hover:border-slate-700 transition-all space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  {/* Left: Method & Route */}
                  <div className="flex items-center gap-3">
                    <span
                      className={`text-xs font-mono font-bold px-2.5 py-1 rounded-md border ${getMethodBadgeClass(
                        endpoint.method
                      )}`}
                    >
                      {endpoint.method}
                    </span>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-semibold text-white tracking-wide">
                          {endpoint.route}
                        </span>
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
                          {endpoint.runtime}
                        </span>
                      </div>
                      <div className="text-xs text-slate-400 mt-0.5 line-clamp-1">{endpoint.description}</div>
                    </div>
                  </div>

                  {/* Right: Actions */}
                  <div className="flex items-center gap-2 self-end sm:self-center">
                    <button
                      onClick={() => openEndpointTester(endpoint, 'snippets')}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-800 hover:border-slate-700 hover:bg-slate-800 text-slate-300 text-xs font-mono flex items-center gap-1.5 transition-all"
                      title="Lihat Code Snippets"
                    >
                      <Code2 className="w-3.5 h-3.5 text-amber-400" />
                      <span>Snippets</span>
                    </button>
                    <button
                      onClick={() => openEndpointTester(endpoint, 'tester')}
                      className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 transition-all shadow-sm"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>Test Function</span>
                    </button>
                  </div>
                </div>

                {/* Sub-meta details bar */}
                <div className="pt-2 border-t border-slate-800/60 flex flex-wrap items-center justify-between gap-y-2 text-[11px] font-mono text-slate-400">
                  <div className="flex items-center gap-4">
                    <span className="flex items-center gap-1.5">
                      <Clock className="w-3 h-3 text-slate-500" />
                      Terakhir: <span className="text-slate-300 font-semibold">{endpoint.lastExecuted}</span>
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                      Status: <span className="text-emerald-400 font-semibold">{endpoint.status}</span>
                    </span>
                  </div>

                  <div className="flex items-center gap-4">
                    <span>
                      Rata-rata: <span className="text-amber-400 font-semibold">{endpoint.avgLatency}</span>
                    </span>
                    <span>
                      Panggilan 24h: <span className="text-slate-300 font-semibold">{endpoint.invocations24h}</span>
                    </span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* 3 & 4. TEST / PLAYGROUND & CODE SNIPPET DRAWER */}
      {drawerOpen && selectedEndpoint && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="relative w-full max-w-4xl max-h-[92vh] flex flex-col bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden">
            {/* Drawer Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800 bg-slate-950/60">
              <div className="flex items-center gap-3">
                <span
                  className={`text-xs font-mono font-bold px-2.5 py-1 rounded-md border ${getMethodBadgeClass(
                    selectedEndpoint.method
                  )}`}
                >
                  {selectedEndpoint.method}
                </span>
                <div>
                  <h3 className="text-sm font-bold text-white font-mono flex items-center gap-2">
                    {selectedEndpoint.route}
                  </h3>
                  <p className="text-[11px] text-slate-400 mt-0.5">{selectedEndpoint.name}</p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {/* Tabs Switcher: Tester vs Snippets */}
                <div className="flex items-center bg-slate-900 p-1 rounded-lg border border-slate-800 text-xs">
                  <button
                    onClick={() => setActiveDrawerTab('tester')}
                    className={`px-3 py-1 rounded font-medium transition-colors ${
                      activeDrawerTab === 'tester'
                        ? 'bg-amber-500 text-slate-950 font-bold'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Playground Tester
                  </button>
                  <button
                    onClick={() => setActiveDrawerTab('snippets')}
                    className={`px-3 py-1 rounded font-medium transition-colors ${
                      activeDrawerTab === 'snippets'
                        ? 'bg-amber-500 text-slate-950 font-bold'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Code Snippets
                  </button>
                </div>

                <button
                  onClick={() => setDrawerOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors ml-2"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Drawer Content */}
            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {/* TAB 1: PLAYGROUND TESTER */}
              {activeDrawerTab === 'tester' && (
                <div className="space-y-5">
                  {/* Target URL Preview */}
                  <div className="p-3 rounded-lg border border-slate-800 bg-slate-950/60 flex items-center gap-2">
                    <span className="text-[10px] font-mono uppercase text-slate-500 font-bold">Edge URL:</span>
                    <span className="text-xs font-mono text-amber-400 truncate flex-1">
                      {baseUrl}
                      {selectedEndpoint.route}
                      {queryParams.filter((p) => p.enabled && p.key).length > 0 && (
                        <span className="text-emerald-400">
                          ?
                          {queryParams
                            .filter((p) => p.enabled && p.key)
                            .map((p) => `${p.key}=${p.value}`)
                            .join('&')}
                        </span>
                      )}
                    </span>
                    <button
                      onClick={() =>
                        handleCopy(
                          `${baseUrl}${selectedEndpoint.route}${
                            queryParams.filter((p) => p.enabled && p.key).length > 0
                              ? `?${queryParams
                                  .filter((p) => p.enabled && p.key)
                                  .map((p) => `${p.key}=${p.value}`)
                                  .join('&')}`
                              : ''
                          }`,
                          'edge-url'
                        )
                      }
                      className="p-1 rounded text-slate-400 hover:text-white"
                      title="Copy URL"
                    >
                      {copiedKey === 'edge-url' ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>

                  {/* Section A: Headers */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider font-mono">
                        Request Headers ({headers.length})
                      </h4>
                      <button
                        onClick={handleAddHeader}
                        className="text-[11px] font-mono text-amber-400 hover:text-amber-300 flex items-center gap-1"
                      >
                        <Plus className="w-3 h-3" /> Tambah Header
                      </button>
                    </div>

                    <div className="space-y-1.5">
                      {headers.map((h, idx) => (
                        <div key={idx} className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={h.enabled}
                            onChange={(e) => handleHeaderChange(idx, 'enabled', e.target.checked)}
                            className="rounded border-slate-700 bg-slate-900 text-amber-500 focus:ring-0"
                          />
                          <input
                            type="text"
                            placeholder="Header Key (e.g. Authorization)"
                            value={h.key}
                            onChange={(e) => handleHeaderChange(idx, 'key', e.target.value)}
                            className="flex-1 bg-slate-950 border border-slate-800 focus:border-amber-500 rounded px-2.5 py-1.5 text-xs font-mono text-slate-200 placeholder-slate-600 focus:outline-none"
                          />
                          <input
                            type="text"
                            placeholder="Header Value"
                            value={h.value}
                            onChange={(e) => handleHeaderChange(idx, 'value', e.target.value)}
                            className="flex-1 bg-slate-950 border border-slate-800 focus:border-amber-500 rounded px-2.5 py-1.5 text-xs font-mono text-slate-200 placeholder-slate-600 focus:outline-none"
                          />
                          <button
                            onClick={() => handleRemoveHeader(idx)}
                            className="p-1.5 text-slate-500 hover:text-rose-400 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                      {headers.length === 0 && (
                        <p className="text-[11px] text-slate-500 italic">Tidak ada custom header.</p>
                      )}
                    </div>
                  </div>

                  {/* Section B: Query Params */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider font-mono">
                        Query Parameters ({queryParams.length})
                      </h4>
                      <button
                        onClick={handleAddParam}
                        className="text-[11px] font-mono text-amber-400 hover:text-amber-300 flex items-center gap-1"
                      >
                        <Plus className="w-3 h-3" /> Tambah Parameter
                      </button>
                    </div>

                    <div className="space-y-1.5">
                      {queryParams.map((p, idx) => (
                        <div key={idx} className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={p.enabled}
                            onChange={(e) => handleParamChange(idx, 'enabled', e.target.checked)}
                            className="rounded border-slate-700 bg-slate-900 text-amber-500 focus:ring-0"
                          />
                          <input
                            type="text"
                            placeholder="Param Key"
                            value={p.key}
                            onChange={(e) => handleParamChange(idx, 'key', e.target.value)}
                            className="flex-1 bg-slate-950 border border-slate-800 focus:border-amber-500 rounded px-2.5 py-1.5 text-xs font-mono text-slate-200 placeholder-slate-600 focus:outline-none"
                          />
                          <input
                            type="text"
                            placeholder="Param Value"
                            value={p.value}
                            onChange={(e) => handleParamChange(idx, 'value', e.target.value)}
                            className="flex-1 bg-slate-950 border border-slate-800 focus:border-amber-500 rounded px-2.5 py-1.5 text-xs font-mono text-slate-200 placeholder-slate-600 focus:outline-none"
                          />
                          <button
                            onClick={() => handleRemoveParam(idx)}
                            className="p-1.5 text-slate-500 hover:text-rose-400 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                      {queryParams.length === 0 && (
                        <p className="text-[11px] text-slate-500 italic">Tidak ada query parameter.</p>
                      )}
                    </div>
                  </div>

                  {/* Section C: JSON Body (if POST/PUT/DELETE) */}
                  {['POST', 'PUT', 'DELETE'].includes(selectedEndpoint.method) && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider font-mono">
                          JSON Request Body
                        </h4>
                        <button
                          onClick={() => {
                            try {
                              const parsed = JSON.parse(bodyText);
                              setBodyText(JSON.stringify(parsed, null, 2));
                            } catch {}
                          }}
                          className="text-[11px] font-mono text-slate-400 hover:text-slate-200"
                        >
                          Format JSON
                        </button>
                      </div>

                      <textarea
                        value={bodyText}
                        onChange={(e) => setBodyText(e.target.value)}
                        rows={6}
                        placeholder="{ &quot;key&quot;: &quot;value&quot; }"
                        className="w-full bg-slate-950 border border-slate-800 focus:border-amber-500 rounded-lg p-3 text-xs font-mono text-slate-200 focus:outline-none leading-relaxed"
                      />
                    </div>
                  )}

                  {/* Trigger Send Button */}
                  <div className="pt-2 flex justify-end">
                    <button
                      onClick={handleSendRequest}
                      disabled={isSending}
                      className="px-5 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 active:scale-95 disabled:opacity-50 text-slate-950 font-bold text-xs flex items-center gap-2 transition-all shadow-md cursor-pointer"
                    >
                      {isSending ? (
                        <>
                          <RefreshCw className="w-4 h-4 animate-spin" />
                          <span>Routing to Global Edge...</span>
                        </>
                      ) : (
                        <>
                          <Send className="w-4 h-4 fill-current" />
                          <span>Send Request</span>
                        </>
                      )}
                    </button>
                  </div>

                  {/* Section D: Response Viewer */}
                  {responseResult && (
                    <div className="border border-slate-800 rounded-xl bg-slate-950 overflow-hidden space-y-0">
                      <div className="px-4 py-2.5 bg-slate-900 border-b border-slate-800 flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <span className="text-xs font-bold font-mono px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                            {responseResult.status} {responseResult.statusText}
                          </span>
                          <span className="text-xs font-mono text-slate-400">
                            Latency:{' '}
                            <span className="text-emerald-400 font-semibold">
                              {responseResult.durationMs}ms
                            </span>
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            onClick={() =>
                              handleCopy(JSON.stringify(responseResult.data, null, 2), 'response-body')
                            }
                            className="px-2 py-1 rounded text-[11px] font-mono text-slate-300 hover:bg-slate-800 flex items-center gap-1"
                          >
                            {copiedKey === 'response-body' ? (
                              <Check className="w-3 h-3 text-emerald-400" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                            <span>Copy JSON</span>
                          </button>
                        </div>
                      </div>

                      <div className="p-4 space-y-3">
                        {/* Response Headers brief */}
                        <div className="text-[10px] font-mono text-slate-400 space-y-0.5 bg-slate-900/50 p-2.5 rounded-lg border border-slate-800/80">
                          {Object.entries(responseResult.headers).map(([key, val]) => (
                            <div key={key}>
                              <span className="text-slate-500">{key}:</span>{' '}
                              <span className="text-slate-300">{val}</span>
                            </div>
                          ))}
                        </div>

                        {/* Response Body Payload */}
                        <pre className="text-xs font-mono text-emerald-400 bg-slate-950 p-3 rounded-lg overflow-x-auto leading-relaxed border border-slate-800">
                          {JSON.stringify(responseResult.data, null, 2)}
                        </pre>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: CODE SNIPPETS GENERATOR */}
              {activeDrawerTab === 'snippets' && (
                <div className="space-y-4">
                  {/* Language Selector */}
                  <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => setActiveSnippetLang('curl')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold transition-all ${
                          activeSnippetLang === 'curl'
                            ? 'bg-amber-500 text-slate-950'
                            : 'text-slate-400 hover:text-white hover:bg-slate-800'
                        }`}
                      >
                        cURL
                      </button>
                      <button
                        onClick={() => setActiveSnippetLang('javascript')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold transition-all ${
                          activeSnippetLang === 'javascript'
                            ? 'bg-amber-500 text-slate-950'
                            : 'text-slate-400 hover:text-white hover:bg-slate-800'
                        }`}
                      >
                        JavaScript (fetch)
                      </button>
                      <button
                        onClick={() => setActiveSnippetLang('typescript')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold transition-all ${
                          activeSnippetLang === 'typescript'
                            ? 'bg-amber-500 text-slate-950'
                            : 'text-slate-400 hover:text-white hover:bg-slate-800'
                        }`}
                      >
                        TypeScript SDK
                      </button>
                    </div>

                    <button
                      onClick={() =>
                        handleCopy(
                          activeSnippetLang === 'curl'
                            ? snippets.curl
                            : activeSnippetLang === 'javascript'
                            ? snippets.js
                            : snippets.ts,
                          'active-snippet'
                        )
                      }
                      className="px-3 py-1.5 rounded-lg border border-slate-800 bg-slate-950 hover:border-slate-700 text-xs font-mono text-slate-300 flex items-center gap-1.5 transition-all"
                    >
                      {copiedKey === 'active-snippet' ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          <span className="text-emerald-400">Tersalin!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Salin Kode</span>
                        </>
                      )}
                    </button>
                  </div>

                  {/* Code Display Area */}
                  <div className="relative rounded-xl border border-slate-800 bg-slate-950 p-4 overflow-x-auto">
                    <pre className="text-xs font-mono text-slate-200 leading-relaxed">
                      {activeSnippetLang === 'curl' && snippets.curl}
                      {activeSnippetLang === 'javascript' && snippets.js}
                      {activeSnippetLang === 'typescript' && snippets.ts}
                    </pre>
                  </div>

                  <p className="text-[11px] text-slate-400">
                    Snippet kode dihasilkan secara dinamis berdasarkan parameter, header, dan endpoint route yang aktif.
                  </p>
                </div>
              )}
            </div>

            {/* Drawer Footer */}
            <div className="px-5 py-3 border-t border-slate-800 bg-slate-950/40 flex items-center justify-between text-xs text-slate-500 font-mono">
              <span className="flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-emerald-400" />
                Edge POP: Auto-Anycast
              </span>
              <button
                onClick={() => setDrawerOpen(false)}
                className="text-slate-400 hover:text-slate-200"
              >
                Tutup Playground
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default HubEdgeFunctionsTab;
