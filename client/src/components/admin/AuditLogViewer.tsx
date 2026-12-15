import React, { useState, useEffect } from 'react';
import { History } from 'lucide-react';

export const AuditLogViewer: React.FC = () => {
  const [logs, setLogs] = useState<any[]>([]);
  const [actionFilter, setActionFilter] = useState('');
  const [loading, setLoading] = useState(false);

  const fetchLogs = async () => {
    setLoading(true);
    try {
      const url = actionFilter ? `/api/audit?action=${actionFilter}` : '/api/audit';
      const res = await fetch(url);
      const data = await res.json();
      if (data.success) {
        setLogs(data.logs);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, [actionFilter]);

  return (
    <div className="space-y-6 select-none">
      <div className="flex items-center justify-between flex-wrap gap-2 pb-3 border-b border-gray-200">
        <div>
          <h2 className="text-base font-bold text-gray-900">Audit Trail &amp; Compliance Activity Logs</h2>
          <p className="text-xs text-gray-500 mt-0.5">
            Immutable ledger of price modifications, voided bills, customer refunds, GST updates, and adjustments
          </p>
        </div>

        <div className="flex items-center space-x-2">
          <select
            value={actionFilter}
            onChange={e => setActionFilter(e.target.value)}
            className="px-3 py-1.5 bg-white border border-gray-200 rounded-lg text-xs text-gray-900 focus:outline-none focus:border-[#D9232E]"
          >
            <option value="">All Actions</option>
            <option value="START_SESSION">Start Session</option>
            <option value="STOP_SESSION">Stop Session</option>
            <option value="VOID_BILL">Void Bill</option>
            <option value="PROCESS_REFUND">Refund</option>
            <option value="UPDATE_GST_SETTINGS">GST Setting Change</option>
            <option value="UPDATE_SERVICE">Service Price Change</option>
            <option value="ADJUST_LOYALTY_POINTS">Point Adjustment</option>
          </select>

          <button
            onClick={fetchLogs}
            className="px-3 py-1.5 rounded-lg bg-white hover:bg-gray-50 text-gray-700 text-xs font-semibold border border-gray-200"
          >
            Refresh
          </button>
        </div>
      </div>

      {/* Logs Table */}
      <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-xs">
        <table className="w-full text-left text-xs">
          <thead className="bg-gray-50 text-gray-500 font-semibold uppercase border-b border-gray-200">
            <tr>
              <th className="py-3 px-4">Timestamp</th>
              <th className="py-3 px-4">User</th>
              <th className="py-3 px-4">Action</th>
              <th className="py-3 px-4">Entity</th>
              <th className="py-3 px-4">Reason / Notes</th>
              <th className="py-3 px-4">Value Changes</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 text-gray-700">
            {logs.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-10 text-center text-gray-400">
                  No audit entries found matching this filter.
                </td>
              </tr>
            ) : (
              logs.map(l => (
                <tr key={l.id} className="hover:bg-gray-50 transition-colors">
                  <td className="py-3 px-4 text-gray-500 whitespace-nowrap">
                    {new Date(l.created_at).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}
                  </td>
                  <td className="py-3 px-4 font-bold text-gray-900 whitespace-nowrap">
                    {l.user_name || 'System'}
                  </td>
                  <td className="py-3 px-4">
                    <span className="px-2 py-0.5 rounded bg-red-50 text-[#D9232E] border border-red-100 text-[10px] font-bold">
                      {l.action}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-gray-500">
                    {l.entity_type} {l.entity_id ? `#${l.entity_id}` : ''}
                  </td>
                  <td className="py-3 px-4 text-gray-700 max-w-xs truncate">
                    {l.reason || '—'}
                  </td>
                  <td className="py-3 px-4 font-mono text-[10px] text-gray-500 max-w-xs truncate">
                    {l.new_values_json || l.old_values_json || '—'}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

    </div>
  );
};
