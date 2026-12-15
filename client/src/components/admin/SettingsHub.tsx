import React, { useState } from 'react';
import {
  Settings,
  Download,
  RotateCcw,
  Search,
  CheckCircle2,
  Server,
  Building,
  Gamepad2,
  Coffee,
  Users,
  ShieldCheck,
  Cpu,
  ArrowRight
} from 'lucide-react';

interface Props {
  onNavigateSection?: (section: string) => void;
}

export const SettingsHub: React.FC<Props> = ({ onNavigateSection }) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [isRestoring, setIsRestoring] = useState(false);
  const [restoreFile, setRestoreFile] = useState<File | null>(null);
  const [confirmInput, setConfirmInput] = useState('');
  const [restoreMessage, setRestoreMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const categories = [
    {
      group: 'BUSINESS',
      icon: Building,
      items: [
        { title: 'Tax & GSTIN (CGST, SGST, Slabs)', section: 'ADMIN_GST', desc: 'Tax slabs, legal business name, state code' },
        { title: 'Receipt Design & Thermal Printer', section: 'ADMIN_RECEIPT', desc: '80mm / A4 printer templates, UPI QR codes, footers' },
        { title: 'Order Number Series & Billing Defaults', section: 'ADMIN_BILLING', desc: 'Starting order number, auto-increment series, custom order overrides' },
      ]
    },
    {
      group: 'ENTERTAINMENT',
      icon: Gamepad2,
      items: [
        { title: 'Services & Pricing Models', section: 'ADMIN_SERVICES', desc: 'Hourly tariffs, overtime rounding, grace periods, minimum charge' },
        { title: 'Stations & Venue Resources', section: 'ADMIN_STATIONS', desc: 'Manage gaming consoles, pool tables, simulator rigs, areas, and codes' },
        { title: 'Happy Hour Schedules', section: 'ADMIN_HAPPY_HOURS', desc: 'Recurring weekday and weekend discount promotions' },
      ]
    },
    {
      group: 'CAFE & KITCHEN',
      icon: Coffee,
      items: [
        { title: 'Products & Modifiers', section: 'ADMIN_CAFE', desc: 'Cafe menu items, variants, dairy options, toppings' },
        { title: 'Inventory & Stock History', section: 'ADMIN_INVENTORY', desc: 'Current stock, low inventory thresholds, wastage ledger' },
      ]
    },
    {
      group: 'CUSTOMERS & LOYALTY',
      icon: Users,
      items: [
        { title: 'Memberships & VIP Benefits', section: 'ADMIN_MEMBERSHIP', desc: 'Subscription tiers, complimentary hours per month, discounts' },
        { title: 'Loyalty Rewards Program', section: 'ADMIN_LOYALTY', desc: 'Point earn multipliers, spend thresholds, instant redemption' },
      ]
    },
    {
      group: 'STAFF & SECURITY',
      icon: ShieldCheck,
      items: [
        { title: 'Staff Accounts & Roles (RBAC)', section: 'ADMIN_USERS', desc: 'Cashier, Manager, Owner permissions, passwords, statuses' },
        { title: 'Audit Trail & Activity Log', section: 'ADMIN_AUDIT', desc: 'Tamper-evident logs of price changes, refunds, and voids' },
      ]
    },
    {
      group: 'SYSTEM & DATA',
      icon: Cpu,
      items: [
        { title: 'Firebase Cloud Status', section: 'ADMIN_FIREBASE', desc: 'Active cloud project, network reachability, and sync status' },
        { title: 'System Diagnostics & Operations', section: 'ADMIN_SETTINGS', desc: 'App health, database integrity, snapshots, live mode transition' },
        { title: 'Sales Analytics & Reports', section: 'ADMIN_REPORTS', desc: 'Daily Z-report, category revenues, GST summary' },
      ]
    }
  ];

  const handleDownloadSqliteBackup = async () => {
    try {
      const token = localStorage.getItem('vw_token');
      const headers: Record<string, string> = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch('/api/settings/backup/sqlite', { headers });
      if (!res.ok) throw new Error('Backup download failed');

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
      alert(`Backup failed: ${e.message}`);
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
      alert('Please select a .sqlite file to restore.');
      return;
    }
    if (confirmInput.trim() !== 'RESTORE') {
      alert('Please type "RESTORE" in the confirmation box to proceed.');
      return;
    }

    setIsRestoring(true);
    setRestoreMessage(null);

    try {
      // Read file as base64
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
          text: `Database successfully restored! A safety backup was automatically created at ${data.safetyBackupCreated || 'safety snapshot'}. Reloading application in 2 seconds...`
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

  return (
    <div className="space-y-6 select-none">
      
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-gray-200">
        <div>
          <h2 className="text-xl font-bold text-[#2E070F]">Settings &amp; Configuration Hub</h2>
          <p className="text-xs text-gray-500 mt-0.5">
            Configure business rules, entertainment tariffs, GST, staff permissions, and database backups
          </p>
        </div>
      </div>

      {/* Settings Search Bar */}
      <div className="relative">
        <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-3" />
        <input
          type="text"
          placeholder="Filter settings by keyword: 'GST', 'PS5 price', 'Happy hour', 'Receipt', 'Membership'..."
          value={searchTerm}
          onChange={e => setSearchTerm(e.target.value)}
          className="w-full pl-10 pr-4 py-2.5 bg-white border border-gray-200 rounded-xl text-xs text-gray-900 placeholder-gray-400 focus:outline-none focus:border-[#84353F] shadow-xs"
        />
      </div>

      {/* Categorized Settings Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {categories.map((cat, idx) => {
          const GroupIcon = cat.icon;
          const filteredItems = cat.items.filter(it =>
            !searchTerm.trim() ||
            it.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
            it.desc.toLowerCase().includes(searchTerm.toLowerCase())
          );

          if (filteredItems.length === 0) return null;

          return (
            <div
              key={idx}
              className="bg-white border border-gray-200/80 rounded-2xl p-5 shadow-xs flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center space-x-2 pb-3 border-b border-gray-100 mb-3">
                  <div className="w-7 h-7 rounded-lg bg-[#84353F]/10 text-[#84353F] flex items-center justify-center">
                    <GroupIcon className="w-4 h-4" />
                  </div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#6A1622]">
                    {cat.group}
                  </h3>
                </div>

                <div className="space-y-2">
                  {filteredItems.map((item, i) => (
                    <div
                      key={i}
                      onClick={() => onNavigateSection && onNavigateSection(item.section)}
                      className="p-3 rounded-xl hover:bg-[#FAF7F7] border border-gray-100 hover:border-gray-200 cursor-pointer transition-colors flex items-center justify-between group"
                    >
                      <div className="pr-2">
                        <h4 className="text-xs font-bold text-gray-900 group-hover:text-[#84353F] transition-colors">
                          {item.title}
                        </h4>
                        <p className="text-[11px] text-gray-500 mt-0.5">{item.desc}</p>
                      </div>
                      <ArrowRight className="w-4 h-4 text-gray-300 group-hover:text-[#84353F] transition-colors shrink-0" />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Database Maintenance, Portability & Safe Recovery Card */}
      <div className="bg-white border border-gray-200/80 rounded-2xl p-6 shadow-sm space-y-5">
        <div className="flex items-center justify-between pb-3 border-b border-gray-100">
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#84353F] text-white flex items-center justify-center shadow-xs">
              <Server className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#2E070F]">
                Database Backup, Portability &amp; Safe Recovery
              </h3>
              <p className="text-[11px] text-gray-500">
                Binary SQLite snapshot management with zero data loss guarantee
              </p>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-100 text-emerald-800 border border-emerald-300">
            Data Protected
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Card 1: Download Backups */}
          <div className="p-5 bg-[#FAF7F7] rounded-2xl border border-gray-200/80 flex flex-col justify-between space-y-4">
            <div>
              <div className="flex items-center space-x-2 mb-1.5">
                <Download className="w-4 h-4 text-[#84353F]" />
                <span className="text-xs font-bold text-[#2E070F]">Download Database Backup</span>
              </div>
              <p className="text-[11px] text-gray-600 leading-relaxed">
                Generates an exact point-in-time binary snapshot of all customers, active memberships, bills, game sessions, services, and inventory.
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

          {/* Card 2: Safe Database Restore */}
          <div className="p-5 bg-[#FAF7F7] rounded-2xl border border-gray-200/80 space-y-3.5">
            <div>
              <div className="flex items-center space-x-2 mb-1.5">
                <RotateCcw className="w-4 h-4 text-amber-700" />
                <span className="text-xs font-bold text-[#2E070F]">Safe Database Restore</span>
              </div>
              <p className="text-[11px] text-gray-600 leading-relaxed">
                Restore a previous <code className="text-[#84353F] font-bold">.sqlite</code> file. Before restoring, the system automatically creates a timestamped safety backup snapshot so your data is never lost.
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
                    Confirm Restore: Type &quot;RESTORE&quot; to apply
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
