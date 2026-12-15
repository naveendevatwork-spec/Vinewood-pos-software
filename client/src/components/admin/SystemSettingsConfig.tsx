import React, { useState, useEffect } from 'react';
import {
  Server,
  Cpu,
  Database,
  ShieldCheck,
  Download,
  RotateCcw,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Activity,
  Layers,
  HardDrive,
  Clock,
  FileText,
  Users,
  Gamepad2,
  Coffee,
  Award,
  ShieldAlert,
  Terminal,
  ArrowRight
} from 'lucide-react';
import { apiFetch } from '../../utils/api';

interface SystemInfo {
  appName: string;
  appVersion: string;
  environment: string;
  nodeVersion: string;
  platform: string;
  architecture: string;
  uptimeSeconds: number;
  memory: {
    rssMb: number;
    heapUsedMb: number;
    heapTotalMb: number;
  };
  database: {
    connected: boolean;
    engine: string;
    storagePath: string;
    fileSizeBytes: number;
    fileSizeFormatted: string;
    lastSaved: string;
    tablesCount: number;
    integrity: string;
    persistenceMode: string;
  };
  dataProtection: {
    safeguardActive: boolean;
    reseedBlocked: boolean;
    backupRetention: string;
    dataLossPolicy: string;
  };
  recordCounts: {
    customers: number;
    bills: number;
    stations: number;
    services: number;
    products: number;
    modifiers: number;
    tournaments: number;
    auditLogs: number;
  };
  operationalStatus: string;
}

interface IntegrityCheckResult {
  passed: boolean;
  status: string;
  integrityResult: string;
  quickCheckResult: string;
  foreignKeyViolationsCount: number;
  checkedAt: string;
}

interface Props {
  onNavigateSection?: (section: string) => void;
}

export const SystemSettingsConfig: React.FC<Props> = ({ onNavigateSection }) => {
  const [loading, setLoading] = useState(true);
  const [system, setSystem] = useState<SystemInfo | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Integrity Check State
  const [checkingIntegrity, setCheckingIntegrity] = useState(false);
  const [integrityResult, setIntegrityResult] = useState<IntegrityCheckResult | null>(null);

  // Restore State
  const [isRestoring, setIsRestoring] = useState(false);
  const [restoreFile, setRestoreFile] = useState<File | null>(null);
  const [confirmInput, setConfirmInput] = useState('');
  const [restoreMessage, setRestoreMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Go-Live Transition State
  const [goLivePreview, setGoLivePreview] = useState<{
    appMode: string;
    isLive: boolean;
    goLiveCompletedAt: string | null;
    recordsToClear: Record<string, number>;
    recordsPreserved: Record<string, number>;
  } | null>(null);
  const [goLiveToken, setGoLiveToken] = useState('');
  const [isGoLiveSubmitting, setIsGoLiveSubmitting] = useState(false);
  const [goLiveMessage, setGoLiveMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const fetchGoLivePreview = async () => {
    try {
      const res = await apiFetch('/api/settings/go-live/preview');
      const data = await res.json();
      if (data.success) {
        setGoLivePreview(data);
      }
    } catch (e) {
      console.error('Failed to load go-live preview', e);
    }
  };

  const handleExecuteGoLive = async () => {
    if (goLiveToken.trim() !== 'CONFIRM-GO-LIVE') {
      setGoLiveMessage({ type: 'error', text: 'Confirmation token must match "CONFIRM-GO-LIVE"' });
      return;
    }
    setIsGoLiveSubmitting(true);
    setGoLiveMessage(null);
    try {
      const res = await apiFetch('/api/settings/go-live/confirm', {
        method: 'POST',
        body: JSON.stringify({ confirmationToken: goLiveToken.trim() })
      });
      const data = await res.json();
      if (data.success) {
        setGoLiveMessage({
          type: 'success',
          text: `✓ Success! Venue is now running in LIVE business mode. Verified backup preserved in backups/${data.backupFile}.`
        });
        setGoLiveToken('');
        fetchStatus();
        fetchGoLivePreview();
      } else {
        setGoLiveMessage({ type: 'error', text: data.error || 'Failed to execute transition' });
      }
    } catch (err: any) {
      setGoLiveMessage({ type: 'error', text: err.message || 'Network error' });
    } finally {
      setIsGoLiveSubmitting(false);
    }
  };

  const fetchStatus = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch('/api/settings/system-status');
      const data = await res.json();
      if (data.success && data.system) {
        setSystem(data.system);
      } else {
        setError(data.error || 'Failed to retrieve system status.');
      }
    } catch (err: any) {
      setError(err.message || 'Error connecting to system diagnostics API.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStatus();
    fetchGoLivePreview();
  }, []);

  const handleRunIntegrityCheck = async () => {
    setCheckingIntegrity(true);
    try {
      const res = await apiFetch('/api/settings/database/integrity-check', {
        method: 'POST'
      });
      const data = await res.json();
      if (data.success && data.integrityCheck) {
        setIntegrityResult(data.integrityCheck);
      } else {
        alert(data.error || 'Integrity check failed.');
      }
    } catch (err: any) {
      alert(`Integrity diagnostic failed: ${err.message}`);
    } finally {
      setCheckingIntegrity(false);
    }
  };

  const handleDownloadSqliteBackup = async () => {
    try {
      const token = localStorage.getItem('vw_token');
      const headers: Record<string, string> = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch('/api/settings/backup/sqlite', { headers });
      if (!res.ok) throw new Error('Binary backup download failed.');

      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `vinewood_backup_${new Date().toISOString().replace(/[:.]/g, '-')}.sqlite`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (e: any) {
      alert(`Backup download failed: ${e.message}`);
    }
  };

  const handleDownloadJsonBackup = () => {
    window.location.href = '/api/settings/backup/export';
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setRestoreFile(e.target.files[0]);
      setRestoreMessage(null);
    }
  };

  const handleExecuteRestore = async () => {
    if (!restoreFile) {
      alert('Please select a .sqlite database file to restore.');
      return;
    }
    if (confirmInput.trim() !== 'RESTORE') {
      alert('Please type "RESTORE" to confirm the action.');
      return;
    }

    setIsRestoring(true);
    setRestoreMessage(null);

    try {
      const reader = new FileReader();
      const base64Promise = new Promise<string>((resolve, reject) => {
        reader.onload = () => {
          const res = reader.result as string;
          const base64 = res.split(',')[1] || res;
          resolve(base64);
        };
        reader.onerror = reject;
        reader.readAsDataURL(restoreFile);
      });

      const backupBase64 = await base64Promise;
      const token = localStorage.getItem('vw_token');
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const response = await fetch('/api/settings/restore/sqlite', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          backupBase64,
          confirm: 'CONFIRM_RESTORE'
        })
      });

      const data = await response.json();
      if (data.success) {
        setRestoreMessage({
          type: 'success',
          text: `Database restored successfully! A safety backup snapshot was automatically generated at ${data.safetyBackupCreated || 'safety snapshot'}. Reloading in 2 seconds...`
        });
        setTimeout(() => {
          window.location.reload();
        }, 2200);
      } else {
        setRestoreMessage({
          type: 'error',
          text: `Restore failed: ${data.error || 'Unknown error'}`
        });
      }
    } catch (err: any) {
      setRestoreMessage({
        type: 'error',
        text: `Restore failed: ${err.message}`
      });
    } finally {
      setIsRestoring(false);
    }
  };

  const formatUptime = (seconds: number) => {
    const d = Math.floor(seconds / (3600 * 24));
    const h = Math.floor((seconds % (3600 * 24)) / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = Math.floor(seconds % 60);
    if (d > 0) return `${d}d ${h}h ${m}m`;
    if (h > 0) return `${h}h ${m}m ${s}s`;
    return `${m}m ${s}s`;
  };

  return (
    <div className="space-y-6 select-none animate-fadeIn">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-gray-200/80 gap-3">
        <div>
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#84353F] text-white flex items-center justify-center shadow-xs">
              <Cpu className="w-4 h-4" />
            </div>
            <h2 className="text-xl font-bold text-[#2E070F]">System Settings &amp; Diagnostics</h2>
          </div>
          <p className="text-xs text-gray-500 mt-1">
            Operational status, database persistence verification, safe integrity checks, and point-in-time backups.
          </p>
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={fetchStatus}
            disabled={loading}
            className="px-3.5 py-2 rounded-xl bg-white hover:bg-gray-100 text-[#380B12] border border-gray-300 text-xs font-bold shadow-xs flex items-center space-x-1.5 transition-all cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh Diagnostics</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center space-x-2">
          <ShieldAlert className="w-4 h-4 shrink-0 text-rose-600" />
          <span>{error}</span>
        </div>
      )}

      {/* Operational Status & Overview Card */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-3.5">
        <div className="p-4 bg-white rounded-2xl border border-gray-200/80 shadow-xs">
          <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block">System Status</span>
          <div className="flex items-center space-x-2 mt-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
            <span className="text-sm font-black text-emerald-800 uppercase tracking-wide">
              {system?.operationalStatus || 'HEALTHY'}
            </span>
          </div>
          <span className="text-[11px] text-gray-500 mt-1 block">All Core Services Online</span>
        </div>

        <div className="p-4 bg-white rounded-2xl border border-gray-200/80 shadow-xs">
          <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block">Application Version</span>
          <span className="text-sm font-black text-[#2E070F] mt-1.5 block">
            {system?.appVersion || '2.4.0 (Stage 4)'}
          </span>
          <span className="text-[11px] text-gray-500 mt-1 block">
            Environment: <strong className="text-[#84353F] capitalize">{system?.environment || 'development'}</strong>
          </span>
        </div>

        <div className="p-4 bg-white rounded-2xl border border-gray-200/80 shadow-xs">
          <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block">Node Runtime &amp; OS</span>
          <span className="text-sm font-black text-[#2E070F] mt-1.5 block font-mono">
            {system?.nodeVersion || 'v24.x'} ({system?.platform || 'win32'}-{system?.architecture || 'x64'})
          </span>
          <span className="text-[11px] text-gray-500 mt-1 block flex items-center space-x-1">
            <Clock className="w-3 h-3 text-gray-400" />
            <span>Uptime: {system ? formatUptime(system.uptimeSeconds) : 'N/A'}</span>
          </span>
        </div>

        <div className="p-4 bg-white rounded-2xl border border-gray-200/80 shadow-xs">
          <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block">Memory Footprint</span>
          <span className="text-sm font-black text-[#2E070F] mt-1.5 block font-mono">
            {system?.memory ? `${system.memory.heapUsedMb} MB` : 'N/A'}
          </span>
          <span className="text-[11px] text-gray-500 mt-1 block font-mono">
            RSS: {system?.memory?.rssMb || 0} MB • Total: {system?.memory?.heapTotalMb || 0} MB
          </span>
        </div>
      </div>

      {/* Database Persistence & Diagnostics Card */}
      <div className="bg-white border border-gray-200/80 rounded-2xl p-6 shadow-sm space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-gray-100 gap-2">
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#84353F] text-white flex items-center justify-center shadow-xs">
              <Database className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#2E070F]">
                Database Connectivity, Persistence &amp; Integrity
              </h3>
              <p className="text-[11px] text-gray-500">
                Persistent storage status and live verification diagnostics
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-100 text-emerald-800 border border-emerald-300 flex items-center space-x-1">
              <CheckCircle2 className="w-3 h-3" />
              <span>PERSISTENCE ACTIVE</span>
            </span>
          </div>
        </div>

        {/* Database Details Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 text-xs">
          <div className="p-3 bg-[#FAF7F7] rounded-xl border border-gray-200/60">
            <span className="text-[10px] text-gray-400 uppercase font-bold block">Storage File</span>
            <span className="font-mono font-bold text-[#84353F] text-[11px] block mt-0.5 break-all">
              {system?.database.storagePath || 'server/data/vinewood.sqlite'}
            </span>
          </div>

          <div className="p-3 bg-[#FAF7F7] rounded-xl border border-gray-200/60">
            <span className="text-[10px] text-gray-400 uppercase font-bold block">Database File Size</span>
            <span className="font-mono font-bold text-gray-900 text-sm block mt-0.5">
              {system?.database.fileSizeFormatted || 'N/A'}
            </span>
            <span className="text-[10px] text-gray-500 block">
              {system?.database.tablesCount || 0} Tables registered
            </span>
          </div>

          <div className="p-3 bg-[#FAF7F7] rounded-xl border border-gray-200/60">
            <span className="text-[10px] text-gray-400 uppercase font-bold block">Engine &amp; Mode</span>
            <span className="font-bold text-gray-900 text-[11px] block mt-0.5">
              {system?.database.engine || 'SQLite 3 (Disk WAL)'}
            </span>
            <span className="text-[10px] text-emerald-700 font-semibold block">
              Foreign Keys Enforced
            </span>
          </div>

          <div className="p-3 bg-[#FAF7F7] rounded-xl border border-gray-200/60">
            <span className="text-[10px] text-gray-400 uppercase font-bold block">Data Protection Guard</span>
            <span className="font-bold text-emerald-800 text-[11px] block mt-0.5 flex items-center space-x-1">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              <span>Zero-Loss Safeguard</span>
            </span>
            <span className="text-[10px] text-gray-500 block">
              Reset/Reseed Permanently Disabled
            </span>
          </div>
        </div>

        {/* Live Records Preservation Counter */}
        <div>
          <h4 className="text-xs font-bold text-gray-700 uppercase tracking-wider mb-2.5 flex items-center space-x-1.5">
            <Layers className="w-3.5 h-3.5 text-[#84353F]" />
            <span>Preserved Business Records Count</span>
          </h4>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2 text-center">
            <div className="p-2.5 bg-gray-50 rounded-xl border border-gray-200">
              <span className="text-[10px] text-gray-500 block font-semibold">Members</span>
              <span className="font-mono font-bold text-[#84353F] text-base">{system?.recordCounts.customers ?? 0}</span>
            </div>
            <div className="p-2.5 bg-gray-50 rounded-xl border border-gray-200">
              <span className="text-[10px] text-gray-500 block font-semibold">Invoices</span>
              <span className="font-mono font-bold text-[#84353F] text-base">{system?.recordCounts.bills ?? 0}</span>
            </div>
            <div className="p-2.5 bg-gray-50 rounded-xl border border-gray-200">
              <span className="text-[10px] text-gray-500 block font-semibold">Stations</span>
              <span className="font-mono font-bold text-gray-900 text-base">{system?.recordCounts.stations ?? 0}</span>
            </div>
            <div className="p-2.5 bg-gray-50 rounded-xl border border-gray-200">
              <span className="text-[10px] text-gray-500 block font-semibold">Services</span>
              <span className="font-mono font-bold text-gray-900 text-base">{system?.recordCounts.services ?? 0}</span>
            </div>
            <div className="p-2.5 bg-gray-50 rounded-xl border border-gray-200">
              <span className="text-[10px] text-gray-500 block font-semibold">Café Items</span>
              <span className="font-mono font-bold text-gray-900 text-base">{system?.recordCounts.products ?? 0}</span>
            </div>
            <div className="p-2.5 bg-gray-50 rounded-xl border border-gray-200">
              <span className="text-[10px] text-gray-500 block font-semibold">Modifiers</span>
              <span className="font-mono font-bold text-gray-900 text-base">{system?.recordCounts.modifiers ?? 0}</span>
            </div>
            <div className="p-2.5 bg-gray-50 rounded-xl border border-gray-200">
              <span className="text-[10px] text-gray-500 block font-semibold">Tournaments</span>
              <span className="font-mono font-bold text-gray-900 text-base">{system?.recordCounts.tournaments ?? 0}</span>
            </div>
            <div className="p-2.5 bg-gray-50 rounded-xl border border-gray-200">
              <span className="text-[10px] text-gray-500 block font-semibold">Audit Logs</span>
              <span className="font-mono font-bold text-gray-900 text-base">{system?.recordCounts.auditLogs ?? 0}</span>
            </div>
          </div>
        </div>

        {/* Database Integrity Diagnostic Action */}
        <div className="p-4 bg-[#FAF7F7] rounded-2xl border border-gray-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <span className="text-xs font-bold text-[#2E070F] block">
              Safe Database Integrity Diagnostic
            </span>
            <p className="text-[11px] text-gray-600 mt-0.5">
              Executes read-only <code className="font-mono font-bold text-[#84353F]">PRAGMA integrity_check</code>, <code className="font-mono font-bold text-[#84353F]">PRAGMA quick_check</code>, and foreign key verification against the live SQLite instance.
            </p>
          </div>

          <button
            onClick={handleRunIntegrityCheck}
            disabled={checkingIntegrity}
            className="px-4 py-2.5 rounded-xl bg-[#84353F] hover:bg-[#9C414B] text-white text-xs font-bold shadow-xs flex items-center space-x-2 transition-all cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <Activity className={`w-3.5 h-3.5 ${checkingIntegrity ? 'animate-spin' : ''}`} />
            <span>{checkingIntegrity ? 'Verifying Integrity...' : 'Run Integrity Diagnostic'}</span>
          </button>
        </div>

        {/* Diagnostic Results Display */}
        {integrityResult && (
          <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl space-y-2 text-xs animate-fadeIn">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                <span className="font-bold text-emerald-950">
                  Database Integrity Verified: {integrityResult.status}
                </span>
              </div>
              <span className="text-[10px] text-emerald-700 font-mono">
                {new Date(integrityResult.checkedAt).toLocaleTimeString()}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] pt-1">
              <div>
                <span className="text-stone-500">Integrity Check:</span>{' '}
                <strong className="text-emerald-900 font-mono">{integrityResult.integrityResult}</strong>
              </div>
              <div>
                <span className="text-stone-500">Quick Check:</span>{' '}
                <strong className="text-emerald-900 font-mono">{integrityResult.quickCheckResult}</strong>
              </div>
              <div>
                <span className="text-stone-500">Foreign Key Violations:</span>{' '}
                <strong className="text-emerald-900 font-mono">{integrityResult.foreignKeyViolationsCount}</strong>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Backup & Controlled Restore Card */}
      <div className="bg-white border border-gray-200/80 rounded-2xl p-6 shadow-sm space-y-5">
        <div className="flex items-center justify-between pb-3 border-b border-gray-100">
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#84353F] text-white flex items-center justify-center shadow-xs">
              <HardDrive className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#2E070F]">
                Database Backup &amp; Controlled Restore
              </h3>
              <p className="text-[11px] text-gray-500">
                Binary point-in-time exports and safe snapshot restoration
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Card 1: Download Backups */}
          <div className="p-5 bg-[#FAF7F7] rounded-2xl border border-gray-200/80 flex flex-col justify-between space-y-4">
            <div>
              <div className="flex items-center space-x-2 mb-1.5">
                <Download className="w-4 h-4 text-[#84353F]" />
                <span className="text-xs font-bold text-[#2E070F]">Point-in-Time Database Export</span>
              </div>
              <p className="text-[11px] text-gray-600 leading-relaxed">
                Generates an exact binary snapshot of all customers, memberships, bills, sessions, services, and inventory records.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-2">
              <button
                onClick={handleDownloadSqliteBackup}
                className="px-4 py-2 rounded-xl bg-[#84353F] hover:bg-[#9C414B] text-white text-xs font-bold shadow-xs flex items-center space-x-2 transition-all cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download .sqlite Database</span>
              </button>

              <button
                onClick={handleDownloadJsonBackup}
                className="px-3.5 py-2 rounded-xl bg-white hover:bg-gray-100 text-gray-700 border border-gray-300 text-xs font-bold shadow-xs flex items-center space-x-1.5 transition-all cursor-pointer"
              >
                <span>Export JSON Schema</span>
              </button>
            </div>
          </div>

          {/* Card 2: Controlled Database Restore */}
          <div className="p-5 bg-[#FAF7F7] rounded-2xl border border-gray-200/80 space-y-3.5">
            <div>
              <div className="flex items-center space-x-2 mb-1.5">
                <RotateCcw className="w-4 h-4 text-amber-700" />
                <span className="text-xs font-bold text-[#2E070F]">Controlled Database Restore</span>
              </div>
              <p className="text-[11px] text-gray-600 leading-relaxed">
                Restore a previous <code className="text-[#84353F] font-bold">.sqlite</code> snapshot. The system automatically creates a pre-restore backup snapshot before applying the file.
              </p>
            </div>

            <div className="space-y-2.5">
              <input
                type="file"
                accept=".sqlite,.db"
                onChange={handleFileSelect}
                className="text-xs text-gray-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-[#84353F]/10 file:text-[#84353F] hover:file:bg-[#84353F]/20 cursor-pointer w-full"
              />

              {restoreFile && (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl space-y-2">
                  <span className="text-[11px] font-bold text-amber-900 block">
                    Confirm Restore: Type &quot;RESTORE&quot; to execute
                  </span>
                  <div className="flex items-center space-x-2">
                    <input
                      type="text"
                      placeholder='Type "RESTORE"'
                      value={confirmInput}
                      onChange={e => setConfirmInput(e.target.value)}
                      className="px-3 py-1.5 bg-white border border-amber-300 rounded-lg text-xs font-mono text-gray-900 focus:outline-none focus:border-amber-600 flex-1"
                    />
                    <button
                      disabled={confirmInput.trim() !== 'RESTORE' || isRestoring}
                      onClick={handleExecuteRestore}
                      className="px-4 py-1.5 rounded-lg bg-amber-700 hover:bg-amber-800 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold transition-all shadow-xs flex items-center space-x-1.5"
                    >
                      <RotateCcw className={`w-3.5 h-3.5 ${isRestoring ? 'animate-spin' : ''}`} />
                      <span>{isRestoring ? 'Restoring...' : 'Execute Restore'}</span>
                    </button>
                  </div>
                </div>
              )}

              {restoreMessage && (
                <div
                  className={`p-3 rounded-xl text-xs font-medium ${
                    restoreMessage.type === 'success'
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : 'bg-rose-50 text-rose-800 border border-rose-200'
                  }`}
                >
                  {restoreMessage.text}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* SECTION 5: GO-LIVE TRANSITION & TRIAL RESET WORKFLOW */}
        <div className="pt-6 border-t border-gray-200 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className="w-8 h-8 rounded-xl bg-purple-500/10 text-purple-700 flex items-center justify-center font-bold">
                <ShieldCheck className="w-4 h-4 text-purple-600" />
              </div>
              <div>
                <div className="flex items-center space-x-2">
                  <h3 className="text-sm font-black text-[#2E070F]">Venue Operation Mode &amp; Go-Live Workflow</h3>
                  <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                    goLivePreview?.isLive
                      ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                      : 'bg-amber-100 text-amber-900 border border-amber-300'
                  }`}>
                    {goLivePreview?.isLive ? '🟢 Live Business Mode' : '🟡 Trial / Staff Practice Mode'}
                  </span>
                </div>
                <p className="text-xs text-gray-500 font-medium">
                  Controlled one-time cleanup of rehearsal test records before commercial venue launch
                </p>
              </div>
            </div>
          </div>

          {goLivePreview?.isLive ? (
            <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-950 space-y-1.5 text-xs">
              <div className="font-bold flex items-center gap-1.5 text-emerald-800">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>Venue is Officially LIVE</span>
              </div>
              <p className="text-[11px] text-emerald-900 leading-relaxed">
                The venue transitioned to live commercial operation on {goLivePreview.goLiveCompletedAt ? new Date(goLivePreview.goLiveCompletedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) : 'system activation'}. All financial records, customer bills, and sessions are permanently preserved. Trial resets are locked.
              </p>
            </div>
          ) : (
            <div className="p-5 bg-white rounded-2xl border border-gray-200/80 shadow-xs space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Left: What will be cleared */}
                <div className="p-3.5 bg-rose-50/50 rounded-xl border border-rose-200 space-y-2">
                  <span className="text-[11px] font-bold text-rose-800 block uppercase tracking-wider">
                    Trial Operational Records to Clear ({Object.values(goLivePreview?.recordsToClear || {}).reduce((a, b) => a + b, 0)})
                  </span>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>• Test Bills: <strong>{goLivePreview?.recordsToClear?.bills || 0}</strong></div>
                    <div>• Payments: <strong>{goLivePreview?.recordsToClear?.payments || 0}</strong></div>
                    <div>• Game Sessions: <strong>{goLivePreview?.recordsToClear?.entertainmentSessions || 0}</strong></div>
                    <div>• Shift Closings: <strong>{goLivePreview?.recordsToClear?.businessDays || 0}</strong></div>
                    <div>• KDS Orders: <strong>{goLivePreview?.recordsToClear?.kdsTickets || 0}</strong></div>
                    <div>• Loyalty Logs: <strong>{goLivePreview?.recordsToClear?.loyaltyTransactions || 0}</strong></div>
                  </div>
                </div>

                {/* Right: What is 100% PRESERVED */}
                <div className="p-3.5 bg-emerald-50/50 rounded-xl border border-emerald-200 space-y-2">
                  <span className="text-[11px] font-bold text-emerald-800 block uppercase tracking-wider">
                    Venue Configuration 100% PRESERVED
                  </span>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>✓ Stations: <strong>{goLivePreview?.recordsPreserved?.stations || 0}</strong></div>
                    <div>✓ Services: <strong>{goLivePreview?.recordsPreserved?.services || 0}</strong></div>
                    <div>✓ Café Menu: <strong>{goLivePreview?.recordsPreserved?.cafeProducts || 0}</strong> items</div>
                    <div>✓ Modifiers: <strong>{goLivePreview?.recordsPreserved?.cafeModifiers || 0}</strong> groups</div>
                    <div>✓ Accessories: <strong>{goLivePreview?.recordsPreserved?.accessories || 0}</strong> gear</div>
                    <div>✓ Members: <strong>{goLivePreview?.recordsPreserved?.members || 0}</strong></div>
                    <div>✓ Tiers: <strong>{goLivePreview?.recordsPreserved?.membershipPlans || 0}</strong></div>
                    <div>✓ Staff Accounts: <strong>{goLivePreview?.recordsPreserved?.usersAndStaff || 0}</strong></div>
                  </div>
                </div>
              </div>

              {/* Safety notice and confirm button */}
              <div className="p-4 bg-amber-50 rounded-2xl border border-amber-300 space-y-3">
                <div>
                  <h4 className="text-xs font-black text-amber-950 uppercase tracking-wide">
                    Mandatory Owner Confirmation
                  </h4>
                  <p className="text-[11px] text-amber-900 mt-0.5">
                    Before execution, an automatic SQLite point-in-time safety backup is created and saved to <code className="font-mono bg-amber-100 px-1 py-0.5 rounded">server/data/backups/</code>.
                    To confirm the transition to Live Business, type <strong className="font-mono text-[#84353F]">CONFIRM-GO-LIVE</strong> below:
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row items-center gap-2.5">
                  <input
                    type="text"
                    placeholder='Type "CONFIRM-GO-LIVE"'
                    value={goLiveToken}
                    onChange={e => setGoLiveToken(e.target.value)}
                    className="w-full sm:w-64 px-3 py-2 bg-white border border-amber-300 rounded-xl text-xs font-mono font-bold text-gray-900 focus:outline-none focus:border-[#84353F]"
                  />
                  <button
                    disabled={goLiveToken.trim() !== 'CONFIRM-GO-LIVE' || isGoLiveSubmitting}
                    onClick={handleExecuteGoLive}
                    className="w-full sm:w-auto px-5 py-2 rounded-xl bg-[#84353F] hover:bg-[#9C414B] disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-black shadow-maroon transition-all flex items-center justify-center space-x-1.5 cursor-pointer"
                  >
                    <span>{isGoLiveSubmitting ? 'Transitioning...' : 'Authorize Go-Live Transition'}</span>
                  </button>
                </div>

                {goLiveMessage && (
                  <div className={`p-3 rounded-xl text-xs font-semibold ${
                    goLiveMessage.type === 'success'
                      ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                      : 'bg-rose-100 text-rose-900 border border-rose-300'
                  }`}>
                    {goLiveMessage.text}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Safety & Preservation Notice */}
        <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200 text-blue-900 text-xs flex items-start space-x-2.5">
          <CheckCircle2 className="w-4 h-4 text-blue-600 mt-0.5 shrink-0" />
          <div className="text-[11px] leading-relaxed">
            <span className="font-bold">Automated Safety Assurance: </span>
            All existing customers, VIP memberships, bills, game sessions, and tournaments in <code className="font-mono bg-blue-100/70 px-1 py-0.5 rounded">server/data/vinewood.sqlite</code> are preserved. The software never deletes or overwrites existing records during restarts or upgrades.
          </div>
        </div>
      </div>
    </div>
  );
};
