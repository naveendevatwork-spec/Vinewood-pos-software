import React, { useState, useEffect } from 'react';
import { Users, Shield, Check } from 'lucide-react';
import { User } from '../../types';

export const UserManagement: React.FC = () => {
  const [users, setUsers] = useState<User[]>([]);
  const [roles, setRoles] = useState<any[]>([]);
  const [permissions, setPermissions] = useState<any[]>([]);
  const [selectedRole, setSelectedRole] = useState<any | null>(null);

  const fetchData = async () => {
    try {
      const [uRes, sRes] = await Promise.all([
        fetch('/api/auth/staff').then(r => r.json()),
        fetch('/api/settings').then(r => r.json())
      ]);
      if (uRes.success) setUsers(uRes.users);
      if (sRes.success) {
        setRoles(sRes.roles || []);
        setPermissions(sRes.permissions || []);
        if (sRes.roles?.length > 0) setSelectedRole(sRes.roles[0]);
      }
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleTogglePermission = async (permId: number) => {
    if (!selectedRole || selectedRole.name === 'OWNER') return;

    const currentIds = selectedRole.permissionIds || [];
    const newIds = currentIds.includes(permId)
      ? currentIds.filter((id: number) => id !== permId)
      : [...currentIds, permId];

    try {
      await fetch(`/api/settings/roles/${selectedRole.id}/permissions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ permissionIds: newIds })
      });

      setSelectedRole({ ...selectedRole, permissionIds: newIds });
      setRoles(prev => prev.map(r => r.id === selectedRole.id ? { ...r, permissionIds: newIds } : r));
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <div className="space-y-6 select-none">
      <div className="pb-3 border-b border-gray-200">
        <h2 className="text-base font-bold text-gray-900">Staff Accounts &amp; Role-Based Permissions (RBAC)</h2>
        <p className="text-xs text-gray-500 mt-0.5">
          Manage cashier credentials, supervisor authorizations, and granular feature toggles
        </p>
      </div>

      {/* Staff Accounts Table */}
      <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-xs">
        <div className="px-5 py-3 border-b border-gray-200 bg-gray-50 flex justify-between items-center">
          <span className="text-xs font-bold uppercase tracking-wider text-gray-700">
            Active Staff Accounts ({users.length})
          </span>
          <span className="text-[11px] text-gray-500">Demo staff accounts available</span>
        </div>

        <table className="w-full text-left text-xs">
          <thead className="bg-white text-gray-500 uppercase font-semibold border-b border-gray-100">
            <tr>
              <th className="py-3 px-4">Name</th>
              <th className="py-3 px-4">Username</th>
              <th className="py-3 px-4">Role Tier</th>
              <th className="py-3 px-4">Phone</th>
              <th className="py-3 px-4 text-center">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 text-gray-700">
            {users.map(u => (
              <tr key={u.id} className="hover:bg-gray-50 transition-colors">
                <td className="py-3 px-4 font-bold text-gray-900">{u.name}</td>
                <td className="py-3 px-4 font-mono font-semibold text-[#D9232E]">{u.username}</td>
                <td className="py-3 px-4">
                  <span className="px-2 py-0.5 rounded bg-gray-100 text-gray-700 font-semibold border border-gray-200">
                    {u.role_name}
                  </span>
                </td>
                <td className="py-3 px-4 text-gray-500">{u.phone || '—'}</td>
                <td className="py-3 px-4 text-center">
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                    {u.status}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Role-Based Permissions Matrix */}
      {selectedRole && (
        <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-gray-200">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-gray-700">
                Permission Matrix for Role: <span className="text-[#D9232E]">{selectedRole.display_name}</span>
              </h3>
              <p className="text-[11px] text-gray-500 mt-0.5">
                {selectedRole.name === 'OWNER' ? 'Owner has unconditional full access.' : 'Toggle features allowed for this role tier.'}
              </p>
            </div>

            {/* Role selector buttons */}
            <div className="flex space-x-1.5">
              {roles.map(r => (
                <button
                  key={r.id}
                  onClick={() => setSelectedRole(r)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                    selectedRole.id === r.id
                      ? 'bg-[#D9232E] text-white shadow-xs'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  {r.display_name}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {permissions.map(perm => {
              const isGranted = selectedRole.name === 'OWNER' || (selectedRole.permissionIds || []).includes(perm.id);
              return (
                <div
                  key={perm.id}
                  onClick={() => handleTogglePermission(perm.id)}
                  className={`p-3 rounded-lg border text-xs flex items-center justify-between transition-colors ${
                    selectedRole.name === 'OWNER'
                      ? 'bg-gray-50 border-gray-200 opacity-80 cursor-default'
                      : isGranted
                      ? 'bg-[#FDECEC] border-[#D9232E] text-[#D9232E] font-semibold cursor-pointer'
                      : 'bg-white border-gray-200 text-gray-600 hover:border-gray-300 cursor-pointer'
                  }`}
                >
                  <div>
                    <span className="font-bold block text-gray-900">{perm.name}</span>
                    <span className="text-[10px] text-gray-400 font-mono">{perm.code}</span>
                  </div>
                  <div className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                    isGranted ? 'bg-[#D9232E] border-[#D9232E] text-white' : 'border-gray-300'
                  }`}>
                    {isGranted && <Check className="w-3 h-3 stroke-[3]" />}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

    </div>
  );
};
