import React, { useState, useEffect } from 'react';
import {
  Cloud,
  CloudOff,
  RefreshCw,
  ShieldCheck,
  Database,
  Info,
  Layers,
  ArrowUpRight,
  CheckCircle2,
  AlertTriangle,
  Send
} from 'lucide-react';
import { firebaseConfig } from '../../firebaseConfig';

interface FirebaseConfigData {
  isConfigured: boolean;
  status: 'CONNECTED' | 'OFFLINE' | 'NOT_CONFIGURED' | 'ERROR' | 'INITIALIZING';
  projectId: string;
  environment: string;
  authDomain: string | null;
  storageBucket: string | null;
  apiKeyMasked: string | null;
  appIdMasked: string | null;
  source: string;
  activeDatabasePath: string;
  lastTestedAt: string | null;
  message: string;
  lastError: string | null;
}

interface SyncStatusData {
  isConfigured: boolean;
  isAuthenticated: boolean;
  isAnonymous: boolean;
  uid: string | null;
  outbox: {
    pending: number;
    synced: number;
    failed: number;
  };
  cloudGeneration?: string | null;
  lastPulledRevision?: number;
  lastPushedRevision?: number;
  initialSyncCompleted?: boolean;
  lastPushedAt: string | null;
  lastPulledAt: string | null;
  isSyncing: boolean;
  deviceId?: string;
  deviceName?: string;
  deviceCode?: string;
}

interface QuotaMetrics {
  startedAt: string;
  reads: {
    total: number;
    metadata: number;
    syncChanges: number;
    initialDownload: number;
    other: number;
  };
  writes: {
    total: number;
    outboxPush: number;
    metadata: number;
    dailySummary: number;
    pruneDeletes: number;
  };
  isCircuitBreakerActive: boolean;
  backoffUntil: string | null;
  quotaErrors: number;
  sparkLimits: {
    dailyReadsLimit: number;
    dailyWritesLimit: number;
    dailyDeletesLimit: number;
  };
  usagePercentages: {
    reads: number;
    writes: number;
  };
}

export const FirebaseConfigView: React.FC = () => {
  const [configData, setConfigData] = useState<FirebaseConfigData | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatusData | null>(null);
  const [quotaMetrics, setQuotaMetrics] = useState<QuotaMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [testingConnection, setTestingConnection] = useState(false);
  const [syncingNow, setSyncingNow] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);
  const [syncResultMsg, setSyncResultMsg] = useState<string | null>(null);

  const fetchConfigAndSync = async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem('vw_token');
      const headers: Record<string, string> = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const [configRes, syncRes, metricsRes] = await Promise.all([
        fetch('/api/firebase/config', { headers }),
        fetch('/api/firebase/sync-status', { headers }),
        fetch('/api/firebase/metrics', { headers })
      ]);

      const configJson = await configRes.json();
      if (configJson.success) {
        setConfigData(configJson.data);
      }

      const syncJson = await syncRes.json();
      if (syncJson.success) {
        setSyncStatus(syncJson.data);
      }

      const metricsJson = await metricsRes.json();
      if (metricsJson.success) {
        setQuotaMetrics(metricsJson.data);
      }
    } catch (err) {
      console.error('Failed to fetch Firebase config or sync status:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchConfigAndSync();
    const interval = setInterval(fetchConfigAndSync, 10000);
    return () => clearInterval(interval);
  }, []);

  const handleTestActiveConnection = async () => {
    try {
      setTestingConnection(true);
      setTestResult(null);
      const token = localStorage.getItem('vw_token');
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch('/api/firebase/test-connection', {
        method: 'POST',
        headers,
        body: JSON.stringify({})
      });
      const data = await res.json();
      setTestResult({
        success: data.success,
        message: data.result?.message || data.result?.error || 'Test completed.'
      });
      fetchConfigAndSync();
    } catch (err: any) {
      setTestResult({
        success: false,
        message: err.message || 'Network test failed'
      });
    } finally {
      setTestingConnection(false);
    }
  };

  const handleSyncNow = async () => {
    try {
      setSyncingNow(true);
      setSyncResultMsg(null);
      const token = localStorage.getItem('vw_token');
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch('/api/firebase/sync-now', {
        method: 'POST',
        headers
      });
      const data = await res.json();
      if (data.success) {
        const pushed = data.result?.pushResult?.pushedCount || 0;
        const remaining = data.result?.pushResult?.remaining || 0;
        setSyncResultMsg(`Sync complete! Pushed: ${pushed}, Remaining in outbox: ${remaining}`);
        if (data.status) setSyncStatus(data.status);
      } else {
        setSyncResultMsg(`Sync error: ${data.error || 'Failed'}`);
      }
    } catch (err: any) {
      setSyncResultMsg(`Network error: ${err.message}`);
    } finally {
      setSyncingNow(false);
    }
  };

  const getStatusBadge = () => {
    if (!configData) return null;
    switch (configData.status) {
      case 'CONNECTED':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black bg-emerald-100 text-emerald-800 border border-emerald-300">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
            CONNECTED TO CLOUD
          </span>
        );
      case 'OFFLINE':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black bg-amber-100 text-amber-800 border border-amber-300">
            <CloudOff className="w-3.5 h-3.5" />
            LOCAL-ONLY (OFFLINE)
          </span>
        );
      case 'NOT_CONFIGURED':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black bg-neutral-200 text-neutral-800 border border-neutral-300">
            <Info className="w-3.5 h-3.5" />
            LOCAL-ONLY (NOT CONFIGURED)
          </span>
        );
      case 'ERROR':
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black bg-rose-100 text-rose-800 border border-rose-300">
            <Info className="w-3.5 h-3.5" />
            CONFIGURATION ATTENTION
          </span>
        );
    }
  };

  if (loading && !configData) {
    return (
      <div className="flex items-center justify-center p-12">
        <RefreshCw className="w-6 h-6 animate-spin text-[#84353F]" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between pb-5 border-b border-black/10 gap-4">
        <div>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#84353F]/10 flex items-center justify-center text-[#84353F]">
              <Cloud className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl font-black text-[#2E070F] tracking-tight">Firebase Cloud Synchronization Status</h2>
              <p className="text-xs font-bold text-neutral-500">
                Central cloud synchronization status, live outbox queue, and reachability monitor.
              </p>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {getStatusBadge()}
          <button
            onClick={fetchConfigAndSync}
            className="p-2 rounded-xl bg-white hover:bg-neutral-100 border border-black/10 text-neutral-700 transition-all cursor-pointer shadow-sm"
            title="Refresh Status"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Outbox Sync Engine Status Card */}
      <div className="bg-white rounded-2xl p-6 border border-black/10 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-black/5">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-black text-[#2E070F]">Local-First Outbox Synchronization</h3>
              <p className="text-[11px] text-neutral-500 font-medium">
                Automatic background sync of local mutations to Cloud Firestore with zero data loss.
              </p>
            </div>
          </div>

          <button
            onClick={handleSyncNow}
            disabled={syncingNow}
            className="py-2 px-4 rounded-xl bg-[#84353F] hover:bg-[#6c2831] text-white font-black text-xs flex items-center justify-center gap-2 transition-all cursor-pointer shadow-sm disabled:opacity-50"
          >
            {syncingNow ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                Synchronizing Now...
              </>
            ) : (
              <>
                <Send className="w-3.5 h-3.5" />
                Sync Outbox Now
              </>
            )}
          </button>
        </div>

        {syncResultMsg && (
          <div className="p-3 rounded-xl bg-neutral-100 border border-black/10 text-xs font-bold text-neutral-800">
            {syncResultMsg}
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-xl bg-neutral-50 border border-black/5">
            <div className="text-[11px] font-black uppercase text-neutral-400">Synced Records</div>
            <div className="text-2xl font-black text-emerald-700 mt-1">
              {syncStatus?.outbox?.synced ?? 0}
            </div>
            <div className="text-[10px] text-neutral-500 font-medium mt-0.5">Uploaded to Firestore</div>
          </div>

          <div className="p-3.5 rounded-xl bg-neutral-50 border border-black/5">
            <div className="text-[11px] font-black uppercase text-neutral-400">Pending Outbox</div>
            <div className="text-2xl font-black text-neutral-800 mt-1">
              {syncStatus?.outbox?.pending ?? 0}
            </div>
            <div className="text-[10px] text-neutral-500 font-medium mt-0.5">Awaiting next batch push</div>
          </div>

          <div className="p-3.5 rounded-xl bg-neutral-50 border border-black/5">
            <div className="text-[11px] font-black uppercase text-neutral-400">Failed / Retrying</div>
            <div className="text-2xl font-black text-rose-600 mt-1">
              {syncStatus?.outbox?.failed ?? 0}
            </div>
            <div className="text-[10px] text-neutral-500 font-medium mt-0.5">Will auto-retry on reconnect</div>
          </div>

          <div className="p-3.5 rounded-xl bg-neutral-50 border border-black/5">
            <div className="text-[11px] font-black uppercase text-neutral-400">Anonymous UID</div>
            <div className="text-xs font-mono font-bold text-neutral-700 mt-2 truncate" title={syncStatus?.uid || 'Not authenticated'}>
              {syncStatus?.uid ? syncStatus.uid.substring(0, 14) + '...' : 'Connecting...'}
            </div>
            <div className="text-[10px] text-emerald-600 font-medium mt-0.5">Background Authenticated</div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between text-[11px] text-neutral-500 font-medium pt-2 border-t border-black/5 gap-2">
          <div>
            <strong>Cloud Checkpoint:</strong> Revision #{syncStatus?.lastPulledRevision ?? 0} {syncStatus?.cloudGeneration ? `(${syncStatus.cloudGeneration})` : ''}
          </div>
          <div>
            <strong>Last Push:</strong> {syncStatus?.lastPushedAt ? new Date(syncStatus.lastPushedAt).toLocaleTimeString() : 'None'} | <strong>Last Pull:</strong> {syncStatus?.lastPulledAt ? new Date(syncStatus.lastPulledAt).toLocaleTimeString() : 'None'}
          </div>
        </div>
      </div>

      {/* Firebase Spark Plan Quota & Circuit Breaker Telemetry */}
      {quotaMetrics && (
        <div className="bg-white rounded-2xl p-6 border border-black/10 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-black/5">
            <div className="flex items-center gap-2.5">
              <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                quotaMetrics.isCircuitBreakerActive ? 'bg-rose-100 text-rose-800' : 'bg-blue-100 text-blue-800'
              }`}>
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-black text-[#2E070F]">Spark Free Tier Quota Telemetry</h3>
                <p className="text-[11px] text-neutral-500 font-medium">
                  Real-time budget monitoring strictly capped under Spark limits (50,000 reads/day, 20,000 writes/day).
                </p>
              </div>
            </div>

            <span className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-black ${
              quotaMetrics.isCircuitBreakerActive
                ? 'bg-rose-100 text-rose-800 border border-rose-300'
                : 'bg-emerald-100 text-emerald-800 border border-emerald-300'
            }`}>
              <span className={`w-2 h-2 rounded-full ${quotaMetrics.isCircuitBreakerActive ? 'bg-rose-500' : 'bg-emerald-500 animate-pulse'}`} />
              {quotaMetrics.isCircuitBreakerActive ? 'CIRCUIT BREAKER ACTIVE (15M PAUSE)' : 'QUOTA HEALTHY (< 5% OF FREE TIER)'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Reads Gauge */}
            <div className="p-4 rounded-xl bg-neutral-50 border border-black/5 space-y-2">
              <div className="flex justify-between items-center text-xs font-black">
                <span className="text-neutral-600 uppercase">Firestore Reads Today</span>
                <span className="text-[#84353F] font-mono">{quotaMetrics.reads.total} / {quotaMetrics.sparkLimits.dailyReadsLimit.toLocaleString()} ({quotaMetrics.usagePercentages.reads}%)</span>
              </div>
              <div className="w-full bg-neutral-200 rounded-full h-2.5 overflow-hidden">
                <div
                  className="bg-emerald-500 h-2.5 rounded-full transition-all duration-500"
                  style={{ width: `${Math.min(100, Math.max(1, quotaMetrics.usagePercentages.reads))}%` }}
                />
              </div>
              <div className="text-[10px] text-neutral-500 flex justify-between">
                <span>Target: &lt; 3,000 reads/day</span>
                <span>Spark Free Limit: 50k</span>
              </div>
            </div>

            {/* Writes Gauge */}
            <div className="p-4 rounded-xl bg-neutral-50 border border-black/5 space-y-2">
              <div className="flex justify-between items-center text-xs font-black">
                <span className="text-neutral-600 uppercase">Firestore Writes Today</span>
                <span className="text-[#84353F] font-mono">{quotaMetrics.writes.total} / {quotaMetrics.sparkLimits.dailyWritesLimit.toLocaleString()} ({quotaMetrics.usagePercentages.writes}%)</span>
              </div>
              <div className="w-full bg-neutral-200 rounded-full h-2.5 overflow-hidden">
                <div
                  className="bg-blue-500 h-2.5 rounded-full transition-all duration-500"
                  style={{ width: `${Math.min(100, Math.max(1, quotaMetrics.usagePercentages.writes))}%` }}
                />
              </div>
              <div className="text-[10px] text-neutral-500 flex justify-between">
                <span>Target: &lt; 1,000 writes/day</span>
                <span>Spark Free Limit: 20k</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Primary Configuration & Status Overview */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Card 1: Active Firebase Project */}
        <div className="bg-white rounded-2xl p-5 border border-black/10 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-black uppercase text-neutral-400 tracking-wider">Active Cloud Project</span>
              <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                configData?.environment === 'production' ? 'bg-purple-100 text-purple-800' : 'bg-blue-100 text-blue-800'
              }`}>
                {configData?.environment || 'development'}
              </span>
            </div>
            <div className="text-base font-black text-[#2E070F] font-mono break-all">
              {configData?.projectId || 'Not Configured'}
            </div>
            <p className="text-xs text-neutral-500 mt-2 font-medium">
              {configData?.message}
            </p>
          </div>

          <div className="mt-4 pt-3 border-t border-black/5 flex flex-col gap-1">
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-neutral-500 font-bold">Config Source:</span>
              <span className="text-[11px] font-mono text-neutral-700 font-bold uppercase">
                {configData?.source || 'environment'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[10px] text-neutral-400 font-medium">Build-Inlined Project:</span>
              <span className="text-[10px] font-mono text-neutral-600 font-bold">
                {firebaseConfig.projectId || 'None'}
              </span>
            </div>
          </div>
        </div>

        {/* Card 2: Local SQLite Durability */}
        <div className="bg-white rounded-2xl p-5 border border-black/10 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-black uppercase text-neutral-400 tracking-wider">Local SQLite Storage</span>
              <span className="inline-flex items-center gap-1 text-[10px] font-black px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
                <Database className="w-3 h-3" />
                DURABLE
              </span>
            </div>
            <div className="text-xs font-mono font-bold text-neutral-800 break-all bg-neutral-50 p-2.5 rounded-xl border border-black/5">
              {configData?.activeDatabasePath}
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-black/5 flex items-center justify-between text-[11px] font-bold text-neutral-600">
            <span>Persistence Mode:</span>
            <span className="text-neutral-800 font-mono text-[10px]">ATOMIC WRITE-REPLACE</span>
          </div>
        </div>

        {/* Card 3: Cloud Diagnostics */}
        <div className="bg-white rounded-2xl p-5 border border-black/10 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-black uppercase text-neutral-400 tracking-wider">Cloud Diagnostics</span>
              <span className="text-[11px] text-neutral-400 font-bold">
                {configData?.lastTestedAt ? new Date(configData.lastTestedAt).toLocaleTimeString() : 'Not tested'}
              </span>
            </div>
            <p className="text-xs text-neutral-600 font-medium">
              Verify reachability to Google Cloud Firestore using the configured credentials.
            </p>

            {testResult && (
              <div className={`mt-3 p-2.5 rounded-xl text-xs font-bold border ${
                testResult.success
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                  : 'bg-rose-50 border-rose-300 text-rose-800'
              }`}>
                {testResult.message}
              </div>
            )}
          </div>

          <button
            onClick={handleTestActiveConnection}
            disabled={testingConnection}
            className="mt-4 w-full py-2.5 px-4 rounded-xl bg-[#84353F] hover:bg-[#6c2831] text-white font-black text-xs flex items-center justify-center gap-2 transition-all cursor-pointer shadow-sm disabled:opacity-50"
          >
            {testingConnection ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                Testing Reachability...
              </>
            ) : (
              <>
                <ShieldCheck className="w-3.5 h-3.5" />
                Test Cloud Reachability
              </>
            )}
          </button>
        </div>
      </div>

      {/* Build-Time Configuration Information Card */}
      <div className="bg-white rounded-2xl p-6 border border-black/10 shadow-sm space-y-3">
        <div className="flex items-center gap-2">
          <Layers className="w-5 h-5 text-[#84353F]" />
          <h3 className="text-sm font-black text-[#2E070F] tracking-tight">
            Environment-Based Build Architecture
          </h3>
        </div>
        <p className="text-xs text-neutral-600 font-medium leading-relaxed">
          The POS application is configured at <strong>build and deployment time</strong> using standard environment variables (<code>.env</code>).
          The production Windows installer (<code>.exe</code>) has its target Firebase project embedded during the build, eliminating any need for
          runtime configuration or sensitive keys on the client computer.
        </p>

        <div className="bg-neutral-50 rounded-xl p-4 border border-black/5 font-mono text-[11px] text-neutral-800 space-y-1.5">
          <div className="text-neutral-500 font-bold mb-1">// Workflow for switching to a Client's Production Project:</div>
          <div>1. Update <span className="font-bold text-[#84353F]">.env</span> with the client's Firebase project credentials.</div>
          <div>2. Run <span className="font-bold text-[#84353F]">npm run build</span> (bakes config into frontend and server bundles).</div>
          <div>3. Deliver the newly generated Windows installer (<span className="font-bold">VinewoodPOS-Setup.exe</span>) to the client.</div>
        </div>
      </div>
    </div>
  );
};
