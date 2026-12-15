import React, { useState, useEffect } from 'react';
import { Package, AlertTriangle, Plus, Minus, History, Check, X } from 'lucide-react';

export const InventoryManagement: React.FC = () => {
  const [inventory, setInventory] = useState<any[]>([]);
  const [history, setHistory] = useState<any[]>([]);
  const [selectedProduct, setSelectedProduct] = useState<any | null>(null);
  const [adjustType, setAdjustType] = useState<'PURCHASE' | 'WASTAGE' | 'ADJUSTMENT'>('PURCHASE');
  const [adjustQty, setAdjustQty] = useState<number>(10);
  const [adjustReason, setAdjustReason] = useState('');
  const [showAdjustModal, setShowAdjustModal] = useState(false);

  const fetchInventory = async () => {
    try {
      const res = await fetch('/api/cafe/inventory');
      const data = await res.json();
      if (data.success) {
        setInventory(data.inventory);
        setHistory(data.history);
      }
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    fetchInventory();
  }, []);

  const handleAdjustSubmit = async () => {
    if (!selectedProduct || !adjustReason.trim()) return;
    try {
      const qtyToSend = adjustType === 'WASTAGE' ? -Math.abs(adjustQty) : Math.abs(adjustQty);
      await fetch('/api/cafe/inventory/adjust', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          product_id: selectedProduct.product_id,
          transaction_type: adjustType,
          quantity: qtyToSend,
          reason: adjustReason
        })
      });
      setShowAdjustModal(false);
      setAdjustReason('');
      fetchInventory();
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <div className="space-y-6 select-none">
      <div className="flex items-center justify-between pb-4 border-b border-gray-200">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Inventory &amp; Stock Control</h2>
          <p className="text-xs text-gray-500 mt-0.5">Track raw stock, purchases, wastage deductions, and low-inventory alerts</p>
        </div>
      </div>

      {/* Inventory Table */}
      <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-gray-50 text-gray-600 font-semibold uppercase text-[11px] border-b border-gray-200 tracking-wider">
              <tr>
                <th className="py-3 px-4">Item Name</th>
                <th className="py-3 px-4">SKU</th>
                <th className="py-3 px-4 text-center">Current Stock</th>
                <th className="py-3 px-4 text-center">Threshold</th>
                <th className="py-3 px-4 text-center">Status</th>
                <th className="py-3 px-4 text-right">Quick Adjust</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {inventory.map(item => {
                const isLow = item.current_stock <= item.low_stock_threshold;
                return (
                  <tr key={item.id} className="hover:bg-gray-50/80 transition-colors">
                    <td className="py-3.5 px-4 font-semibold text-gray-900">{item.product_name}</td>
                    <td className="py-3.5 px-4 text-gray-500 font-mono text-[11px]">{item.sku || '—'}</td>
                    <td className="py-3.5 px-4 text-center font-bold text-sm font-mono text-gray-900">
                      {item.current_stock}
                    </td>
                    <td className="py-3.5 px-4 text-center text-gray-500 font-mono">{item.low_stock_threshold}</td>
                    <td className="py-3.5 px-4 text-center">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        isLow
                          ? 'bg-red-50 text-[#D9232E] border border-red-200'
                          : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      }`}>
                        {isLow ? 'LOW STOCK' : 'IN STOCK'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        onClick={() => {
                          setSelectedProduct(item);
                          setShowAdjustModal(true);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-white hover:bg-gray-50 text-gray-700 hover:text-gray-900 text-xs font-semibold border border-gray-200 shadow-xs transition-colors"
                      >
                        Adjust Stock
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Stock Movement History */}
      <div className="bg-white border border-gray-200 rounded-xl p-5 space-y-3 shadow-xs">
        <h3 className="text-xs font-bold uppercase tracking-wider text-gray-600 flex items-center space-x-2">
          <History className="w-4 h-4 text-[#D9232E]" />
          <span>Recent Stock Movements &amp; Audit Trail</span>
        </h3>

        <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
          {history.length === 0 ? (
            <p className="text-xs text-gray-400 py-4 text-center">No inventory movements recorded yet.</p>
          ) : (
            history.map(h => (
              <div key={h.id} className="p-3 rounded-lg bg-gray-50 border border-gray-100 flex items-center justify-between text-xs">
                <div>
                  <span className="font-semibold text-gray-800">{h.product_name}</span>
                  <span className="text-[11px] text-gray-500 block mt-0.5">
                    {h.reason} · by <span className="text-gray-700 font-medium">{h.authorized_by_name || 'Staff'}</span> · {new Date(h.created_at).toLocaleString()}
                  </span>
                </div>
                <div className="text-right font-mono">
                  <span className={`font-bold text-sm ${h.quantity > 0 ? 'text-emerald-600' : 'text-[#D9232E]'}`}>
                    {h.quantity > 0 ? `+${h.quantity}` : h.quantity}
                  </span>
                  <span className="text-[10px] text-gray-400 block">
                    {h.previous_stock} → {h.new_stock}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Adjust Modal */}
      {showAdjustModal && selectedProduct && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-gray-200 rounded-2xl w-full max-w-md p-6 space-y-4 shadow-xl">
            <div className="flex justify-between items-center pb-3 border-b border-gray-100">
              <div>
                <h3 className="font-bold text-base text-gray-900">Adjust Stock</h3>
                <p className="text-xs text-gray-500">{selectedProduct.product_name}</p>
              </div>
              <button
                onClick={() => setShowAdjustModal(false)}
                className="p-1 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              <div>
                <label className="block text-gray-700 mb-1.5 font-semibold">Transaction Type</label>
                <select
                  value={adjustType}
                  onChange={e => setAdjustType(e.target.value as any)}
                  className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-gray-900 focus:outline-none focus:border-[#D9232E] focus:ring-1 focus:ring-[#D9232E]"
                >
                  <option value="PURCHASE">Stock In / Purchase (+)</option>
                  <option value="WASTAGE">Wastage / Spoilage (-)</option>
                  <option value="ADJUSTMENT">Inventory Count Audit Adjustment</option>
                </select>
              </div>

              <div>
                <label className="block text-gray-700 mb-1.5 font-semibold">Quantity (Portions)</label>
                <input
                  type="number"
                  value={adjustQty}
                  onChange={e => setAdjustQty(Number(e.target.value))}
                  className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-gray-900 font-mono focus:outline-none focus:border-[#D9232E] focus:ring-1 focus:ring-[#D9232E]"
                />
              </div>

              <div>
                <label className="block text-gray-700 mb-1.5 font-semibold">Mandatory Audit Reason</label>
                <input
                  type="text"
                  placeholder="e.g. Received new vendor supply, batch expired..."
                  value={adjustReason}
                  onChange={e => setAdjustReason(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-gray-900 focus:outline-none focus:border-[#D9232E] focus:ring-1 focus:ring-[#D9232E]"
                />
              </div>
            </div>

            <div className="flex justify-end space-x-2 pt-3 border-t border-gray-100">
              <button
                onClick={() => setShowAdjustModal(false)}
                className="px-4 py-2 text-xs text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg font-medium transition-colors"
              >
                Cancel
              </button>
              <button
                disabled={!adjustReason.trim() || adjustQty <= 0}
                onClick={handleAdjustSubmit}
                className="px-4 py-2 bg-[#D9232E] hover:bg-[#B91C26] disabled:opacity-50 text-white font-bold text-xs rounded-lg shadow-xs transition-colors"
              >
                Submit Adjustment
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
