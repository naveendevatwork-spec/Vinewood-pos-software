import React, { useState, useEffect } from 'react';
import {
  WalletCards,
  Plus,
  TrendingUp,
  TrendingDown,
  Calendar,
  Filter,
  DollarSign,
  PieChart,
  Trash2,
  X,
  CheckCircle,
  Tag
} from 'lucide-react';

interface Expense {
  id: number;
  category: string;
  title: string;
  amount: number;
  expense_date: string;
  payment_method: string;
  staff_id?: number | null;
  staff_name?: string;
  description?: string;
  is_recurring?: boolean;
}

interface Summary {
  todayExpenses: number;
  monthExpenses: number;
  todayGrossRevenue: number;
  todayNetProfit: number;
  categoryBreakdown: Array<{ category: string; total: number; count: number }>;
}

export const ExpensesView: React.FC = () => {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [summary, setSummary] = useState<Summary>({
    todayExpenses: 0,
    monthExpenses: 0,
    todayGrossRevenue: 0,
    todayNetProfit: 0,
    categoryBreakdown: []
  });
  const [loading, setLoading] = useState(true);

  // Filters
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [dateFilter, setDateFilter] = useState('');

  // Add Expense Modal
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [formData, setFormData] = useState({
    title: '',
    category: 'MAINTENANCE',
    amount: 1000,
    expense_date: new Date().toISOString().split('T')[0],
    payment_method: 'UPI',
    description: '',
    is_recurring: false
  });

  const fetchExpenses = async () => {
    try {
      setLoading(true);
      let url = '/api/expenses?';
      if (selectedCategory !== 'ALL') url += `category=${selectedCategory}&`;
      if (dateFilter) url += `startDate=${dateFilter}&endDate=${dateFilter}&`;

      const res = await fetch(url);
      const data = await res.json();
      if (data.success) {
        setExpenses(data.expenses);
        if (data.summary) setSummary(data.summary);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchExpenses();
  }, [selectedCategory, dateFilter]);

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const token = localStorage.getItem('vw_token');
      const res = await fetch('/api/expenses', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(formData)
      });
      const data = await res.json();
      if (data.success) {
        setIsAddModalOpen(false);
        setFormData({
          title: '',
          category: 'MAINTENANCE',
          amount: 1000,
          expense_date: new Date().toISOString().split('T')[0],
          payment_method: 'UPI',
          description: '',
          is_recurring: false
        });
        fetchExpenses();
      } else {
        alert(data.error || 'Failed to add expense');
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleDeleteExpense = async (id: number) => {
    if (!confirm('Are you sure you want to archive this expense record?')) return;
    try {
      const token = localStorage.getItem('vw_token');
      await fetch(`/api/expenses/${id}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      fetchExpenses();
    } catch (err) {
      console.error(err);
    }
  };

  const categories = [
    { id: 'ALL', label: 'All Categories' },
    { id: 'RENT', label: 'Rent' },
    { id: 'UTILITIES', label: 'Utilities & Power' },
    { id: 'MAINTENANCE', label: 'Maintenance & Spares' },
    { id: 'INVENTORY', label: 'Cafe Inventory & Stock' },
    { id: 'SALARIES', label: 'Staff Salaries' },
    { id: 'MARKETING', label: 'Marketing' },
    { id: 'MISC', label: 'Miscellaneous' }
  ];

  return (
    <div className="space-y-6">
      {/* Financial Health Overview (Hero Section) */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {/* Today's Gross Revenue */}
        <div className="bg-white p-5 rounded-3xl border border-[#E3DFE0] shadow-card">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#806F73] uppercase tracking-wider">Today's Revenue</span>
            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center font-bold">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-[#271D20] mt-2">
            ₹{summary.todayGrossRevenue.toLocaleString()}
          </div>
          <span className="text-[11px] font-semibold text-emerald-600 mt-1 block">Live paid register sales</span>
        </div>

        {/* Today's Expenses */}
        <div className="bg-white p-5 rounded-3xl border border-[#E3DFE0] shadow-card">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#806F73] uppercase tracking-wider">Today's Expenses</span>
            <div className="w-8 h-8 rounded-xl bg-rose-50 text-[#621F29] flex items-center justify-center font-bold">
              <TrendingDown className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-[#621F29] mt-2">
            ₹{summary.todayExpenses.toLocaleString()}
          </div>
          <span className="text-[11px] font-semibold text-[#806F73] mt-1 block">Club operating costs</span>
        </div>

        {/* Net Operating Profit */}
        <div className={`p-5 rounded-3xl border shadow-card text-white ${
          summary.todayNetProfit >= 0
            ? 'bg-gradient-to-br from-[#4A1820] to-[#621F29] border-[#7A2E38]'
            : 'bg-gradient-to-br from-rose-900 to-red-950 border-red-800'
        }`}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-rose-200 uppercase tracking-wider">Net Operating Profit</span>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/20 text-white font-bold">Today</span>
          </div>
          <div className="text-2xl font-black text-white mt-2">
            ₹{summary.todayNetProfit.toLocaleString()}
          </div>
          <span className="text-[11px] font-medium text-rose-200 mt-1 block">
            Revenue minus operating expenses
          </span>
        </div>

        {/* Month Total Expenses */}
        <div className="bg-white p-5 rounded-3xl border border-[#E3DFE0] shadow-card">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#806F73] uppercase tracking-wider">Month Total Outflow</span>
            <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center font-bold">
              <WalletCards className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-[#271D20] mt-2">
            ₹{summary.monthExpenses.toLocaleString()}
          </div>
          <span className="text-[11px] font-semibold text-[#806F73] mt-1 block">Cumulative monthly expenses</span>
        </div>
      </div>

      {/* Action Header & Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-[#E3DFE0] shadow-card">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-xl bg-[#621F29]/10 text-[#621F29] flex items-center justify-center font-bold">
            <Tag className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-[#271D20]">Expense Register</h2>
            <p className="text-xs font-medium text-[#806F73]">Record rent, repairs, electricity, coffee supplies, and staff expenses</p>
          </div>
        </div>

        <div className="flex items-center space-x-3">
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="px-3 py-2 text-xs font-bold rounded-xl border border-[#E3DFE0] bg-[#F8F6F6] text-[#271D20] cursor-pointer"
          >
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.label}</option>
            ))}
          </select>

          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="px-3 py-1.5 text-xs font-semibold rounded-xl border border-[#E3DFE0] bg-[#F8F6F6] text-[#271D20]"
          />

          {dateFilter && (
            <button
              onClick={() => setDateFilter('')}
              className="p-1.5 text-xs text-[#806F73] hover:text-[#271D20]"
              title="Clear date filter"
            >
              <X className="w-4 h-4" />
            </button>
          )}

          <button
            onClick={() => setIsAddModalOpen(true)}
            className="px-4 py-2 rounded-xl bg-[#621F29] hover:bg-[#4A1820] text-white text-xs font-bold flex items-center space-x-2 shadow-maroon transition-all cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Record Expense</span>
          </button>
        </div>
      </div>

      {/* Expenses Table */}
      <div className="bg-white rounded-3xl border border-[#E3DFE0] shadow-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F8F6F6] border-b border-[#E3DFE0] text-[#806F73] font-bold uppercase tracking-wider">
              <tr>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Title &amp; Note</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Payment Method</th>
                <th className="py-3 px-4">Staff</th>
                <th className="py-3 px-4 text-right">Amount</th>
                <th className="py-3 px-4 text-center">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E3DFE0]">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-[#806F73] font-medium">Loading expenses...</td>
                </tr>
              ) : expenses.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-[#806F73] font-medium">
                    No expense records found for this filter.
                  </td>
                </tr>
              ) : (
                expenses.map((exp) => (
                  <tr key={exp.id} className="hover:bg-[#F8F6F6]/60 transition-colors">
                    <td className="py-3.5 px-4 font-mono font-semibold text-[#271D20]">
                      {exp.expense_date}
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="font-extrabold text-[#271D20] block">{exp.title}</span>
                      {exp.description && (
                        <span className="text-[11px] text-[#806F73] block mt-0.5">{exp.description}</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-[#621F29]/10 text-[#621F29]">
                        {exp.category}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-semibold text-[#271D20]">
                      {exp.payment_method}
                    </td>
                    <td className="py-3.5 px-4 text-[#806F73]">
                      {exp.staff_name || 'Counter Staff'}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono font-black text-sm text-[#621F29]">
                      ₹{exp.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      <button
                        onClick={() => handleDeleteExpense(exp.id)}
                        className="p-1.5 text-gray-400 hover:text-red-600 rounded-lg transition-colors cursor-pointer"
                        title="Archive Expense"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* RECORD EXPENSE MODAL */}
      {isAddModalOpen && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-3xl border border-[#E3DFE0] shadow-2xl max-w-lg w-full p-6 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-[#E3DFE0] pb-3 mb-4">
              <div className="flex items-center space-x-2">
                <div className="w-8 h-8 rounded-xl bg-[#621F29] text-white flex items-center justify-center">
                  <WalletCards className="w-4 h-4" />
                </div>
                <h3 className="text-base font-extrabold text-[#271D20]">Record New Club Expense</h3>
              </div>
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="p-1 rounded-lg text-[#806F73] hover:text-[#271D20]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddExpense} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#271D20] mb-1">Expense Title *</label>
                <input
                  type="text"
                  required
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  placeholder="e.g. BESCOM Electricity Bill / RC Spare Motors"
                  className="w-full px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#271D20] mb-1">Category *</label>
                  <select
                    value={formData.category}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                    className="w-full px-3 py-2 text-sm"
                  >
                    <option value="RENT">Rent &amp; Premises</option>
                    <option value="UTILITIES">Electricity &amp; Utilities</option>
                    <option value="MAINTENANCE">Maintenance &amp; Repairs</option>
                    <option value="INVENTORY">Cafe Stock &amp; Supplies</option>
                    <option value="SALARIES">Staff Salaries</option>
                    <option value="MARKETING">Marketing &amp; Events</option>
                    <option value="MISC">Miscellaneous</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#271D20] mb-1">Amount (₹) *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={formData.amount}
                    onChange={(e) => setFormData({ ...formData, amount: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm font-mono font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#271D20] mb-1">Date *</label>
                  <input
                    type="date"
                    required
                    value={formData.expense_date}
                    onChange={(e) => setFormData({ ...formData, expense_date: e.target.value })}
                    className="w-full px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#271D20] mb-1">Payment Method</label>
                  <select
                    value={formData.payment_method}
                    onChange={(e) => setFormData({ ...formData, payment_method: e.target.value })}
                    className="w-full px-3 py-2 text-sm"
                  >
                    <option value="CASH">Cash</option>
                    <option value="UPI">UPI</option>
                    <option value="CARD">Debit / Credit Card</option>
                    <option value="BANK_TRANSFER">Bank Transfer (NEFT/IMPS)</option>
                    <option value="OTHER">Other</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#271D20] mb-1">Description / Invoice Notes</label>
                <textarea
                  rows={2}
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  placeholder="Vendor name, bill number, notes..."
                  className="w-full px-3 py-2 text-sm"
                />
              </div>

              <div className="flex items-center space-x-2">
                <input
                  type="checkbox"
                  id="rec"
                  checked={formData.is_recurring}
                  onChange={(e) => setFormData({ ...formData, is_recurring: e.target.checked })}
                  className="rounded text-[#621F29] focus:ring-[#621F29]"
                />
                <label htmlFor="rec" className="text-xs font-semibold text-[#271D20] cursor-pointer">
                  Recurring monthly expense (e.g. Rent, Internet, Lease)
                </label>
              </div>

              <div className="flex items-center justify-end space-x-3 pt-4 border-t border-[#E3DFE0]">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-[#E3DFE0] text-xs font-bold text-[#806F73]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#621F29] hover:bg-[#4A1820] text-white text-xs font-bold shadow-maroon"
                >
                  Save Expense
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
