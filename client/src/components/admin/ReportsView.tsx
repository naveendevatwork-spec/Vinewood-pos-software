import React, { useState, useEffect } from 'react';
import {
  TrendingUp, Download, Calendar, DollarSign, Gamepad2, Coffee,
  CreditCard, Award, Filter
} from 'lucide-react';
import { formatISTDateTime } from '../../utils/timezone';

export const ReportsView: React.FC = () => {
  const [activeReport, setActiveReport] = useState<'SALES' | 'STATIONS' | 'CAFE'>('SALES');
  const [salesData, setSalesData] = useState<{ bills: any[]; paymentsByMethod: any[] }>({ bills: [], paymentsByMethod: [] });
  const [utilizationData, setUtilizationData] = useState<any[]>([]);
  const [cafeData, setCafeData] = useState<any[]>([]);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const fetchReports = async () => {
    try {
      if (activeReport === 'SALES') {
        let url = '/api/reports/sales?';
        if (startDate) url += `startDate=${startDate}&`;
        if (endDate) url += `endDate=${endDate}&`;
        const res = await fetch(url).then(r => r.json());
        if (res.success) setSalesData(res);
      } else if (activeReport === 'STATIONS') {
        const res = await fetch('/api/reports/station-utilization').then(r => r.json());
        if (res.success) setUtilizationData(res.utilization);
      } else if (activeReport === 'CAFE') {
        const res = await fetch('/api/reports/cafe-performance').then(r => r.json());
        if (res.success) setCafeData(res.products);
      }
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    fetchReports();
  }, [activeReport, startDate, endDate]);

  const handleExportCSV = () => {
    let csvContent = "data:text/csv;charset=utf-8,";
    if (activeReport === 'SALES') {
      csvContent += "OrderNumber,InvoiceNumber,Date,Customer,Subtotal,Discount,Tax,GrandTotal,Cashier\n";
      salesData.bills.forEach(b => {
        csvContent += `"${b.order_number || ''}","${b.invoice_number}","${formatISTDateTime(b.created_at)}","${b.customer_name || 'Walk-in'}",${b.subtotal},${b.discount_total},${b.cgst_amount + b.sgst_amount},${b.grand_total},"${b.cashier_name || 'Staff'}"\n`;
      });
    } else if (activeReport === 'STATIONS') {
      csvContent += "StationName,Code,Service,TotalSessions,TotalRevenue,HoursPlayed\n";
      utilizationData.forEach(u => {
        csvContent += `"${u.station_name}","${u.code}","${u.service_name}",${u.total_sessions},${u.total_revenue || 0},${u.total_hours_played || 0}\n`;
      });
    } else if (activeReport === 'CAFE') {
      csvContent += "ProductName,Category,Price,CostPrice,QtySold,Revenue,EstimatedMargin\n";
      cafeData.forEach(c => {
        csvContent += `"${c.name}","${c.category_name}",${c.price},${c.cost_price},${c.quantity_sold},${c.total_revenue},${c.estimated_margin}\n`;
      });
    }

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `vinewood_${activeReport.toLowerCase()}_report.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6 select-none">
      <div className="flex items-center justify-between flex-wrap gap-3 pb-4 border-b border-gray-200">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Financial Analytics &amp; Reports</h2>
          <p className="text-xs text-gray-500 mt-0.5">Audit sales breakdown, gaming station utilization, profit margins, and export CSV</p>
        </div>

        <button
          onClick={handleExportCSV}
          className="px-3.5 py-2 rounded-lg bg-white hover:bg-gray-50 text-gray-700 hover:text-gray-900 border border-gray-200 font-semibold text-xs shadow-xs flex items-center space-x-1.5 transition-colors cursor-pointer"
        >
          <Download className="w-4 h-4 text-gray-500" />
          <span>Export CSV</span>
        </button>
      </div>

      {/* Sub tabs */}
      <div className="flex items-center space-x-2 border-b border-gray-200 pb-3">
        {[
          { id: 'SALES', label: 'Sales & Payment Breakdown', icon: DollarSign },
          { id: 'STATIONS', label: 'Gaming Station Utilization', icon: Gamepad2 },
          { id: 'CAFE', label: 'Café Item Profitability', icon: Coffee }
        ].map(tab => {
          const Icon = tab.icon;
          const isSelected = activeReport === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveReport(tab.id as any)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center space-x-1.5 transition-colors cursor-pointer ${
                isSelected
                  ? 'bg-[#D9232E] text-white shadow-xs'
                  : 'bg-white text-gray-700 hover:bg-gray-50 border border-gray-200'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Sales Report View */}
      {activeReport === 'SALES' && (
        <div className="space-y-5">
          {/* Payment Method Totals Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {salesData.paymentsByMethod.map((p, idx) => (
              <div key={idx} className="p-4 bg-white border border-gray-200 rounded-xl shadow-xs">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-gray-500 block mb-1">
                  {p.payment_method}
                </span>
                <span className="text-xl font-bold font-mono text-gray-900">
                  ₹{Number(p.total_amount).toFixed(2)}
                </span>
                <span className="text-[11px] text-gray-400 block mt-1">{p.count} transactions</span>
              </div>
            ))}
          </div>

          <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-gray-50 text-gray-600 font-semibold uppercase text-[11px] border-b border-gray-200 tracking-wider">
                  <tr>
                    <th className="py-3 px-4">Order #</th>
                    <th className="py-3 px-4">Invoice #</th>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Customer</th>
                    <th className="py-3 px-4 text-right">Subtotal</th>
                    <th className="py-3 px-4 text-right">Discount</th>
                    <th className="py-3 px-4 text-right">Tax (GST)</th>
                    <th className="py-3 px-4 text-right">Total</th>
                    <th className="py-3 px-4">Cashier</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 font-mono">
                  {salesData.bills.map(b => (
                    <tr key={b.id} className="hover:bg-gray-50/80 transition-colors">
                      <td className="py-3.5 px-4 font-bold text-xs">
                        {b.order_number ? (
                          <span className="px-2 py-0.5 rounded-lg bg-rose-50 text-[#84353F] font-black border border-rose-200">
                            {b.order_number}
                          </span>
                        ) : (
                          <span className="text-gray-400 font-normal">-</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-bold text-[#84353F]">{b.invoice_number}</td>
                      <td className="py-3.5 px-4 text-gray-500">{formatISTDateTime(b.created_at)}</td>
                      <td className="py-3.5 px-4 font-sans font-medium text-gray-900">{b.customer_name || 'Walk-in'}</td>
                      <td className="py-3.5 px-4 text-right text-gray-600">₹{b.subtotal.toFixed(2)}</td>
                      <td className="py-3.5 px-4 text-right text-emerald-600 font-semibold">₹{b.discount_total.toFixed(2)}</td>
                      <td className="py-3.5 px-4 text-right text-gray-500">₹{(b.cgst_amount + b.sgst_amount).toFixed(2)}</td>
                      <td className="py-3.5 px-4 text-right font-bold text-gray-900">₹{b.grand_total.toFixed(2)}</td>
                      <td className="py-3.5 px-4 font-sans text-gray-600">{b.cashier_name || 'Reception'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Stations Utilization View */}
      {activeReport === 'STATIONS' && (
        <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-gray-50 text-gray-600 font-semibold uppercase text-[11px] border-b border-gray-200 tracking-wider">
                <tr>
                  <th className="py-3 px-4">Station Name</th>
                  <th className="py-3 px-4">Code</th>
                  <th className="py-3 px-4">Service</th>
                  <th className="py-3 px-4 text-center">Sessions Completed</th>
                  <th className="py-3 px-4 text-center">Hours Played</th>
                  <th className="py-3 px-4 text-right">Revenue Generated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 font-mono">
                {utilizationData.map(u => (
                  <tr key={u.station_id} className="hover:bg-gray-50/80 transition-colors">
                    <td className="py-3.5 px-4 font-sans font-semibold text-gray-900">{u.station_name}</td>
                    <td className="py-3.5 px-4 text-[#D9232E] font-bold">{u.code}</td>
                    <td className="py-3.5 px-4 font-sans text-gray-600">{u.service_name}</td>
                    <td className="py-3.5 px-4 text-center text-gray-700">{u.total_sessions}</td>
                    <td className="py-3.5 px-4 text-center font-bold text-blue-600">{u.total_hours_played || 0} hrs</td>
                    <td className="py-3.5 px-4 text-right font-bold text-emerald-600 text-sm">
                      ₹{(u.total_revenue || 0).toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Cafe Profitability View */}
      {activeReport === 'CAFE' && (
        <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-gray-50 text-gray-600 font-semibold uppercase text-[11px] border-b border-gray-200 tracking-wider">
                <tr>
                  <th className="py-3 px-4">Item Name</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4 text-right">Selling Price</th>
                  <th className="py-3 px-4 text-right">Cost Price</th>
                  <th className="py-3 px-4 text-center">Portions Sold</th>
                  <th className="py-3 px-4 text-right">Gross Sales</th>
                  <th className="py-3 px-4 text-right">Est. Gross Margin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 font-mono">
                {cafeData.map(c => (
                  <tr key={c.id} className="hover:bg-gray-50/80 transition-colors">
                    <td className="py-3.5 px-4 font-sans font-semibold text-gray-900">{c.name}</td>
                    <td className="py-3.5 px-4 font-sans text-gray-500">{c.category_name}</td>
                    <td className="py-3.5 px-4 text-right font-bold text-gray-900">₹{c.price}</td>
                    <td className="py-3.5 px-4 text-right text-gray-400">₹{c.cost_price}</td>
                    <td className="py-3.5 px-4 text-center font-semibold text-gray-800">{c.quantity_sold}</td>
                    <td className="py-3.5 px-4 text-right text-gray-900 font-bold">₹{(c.total_revenue || 0).toFixed(2)}</td>
                    <td className="py-3.5 px-4 text-right font-bold text-emerald-600">₹{(c.estimated_margin || 0).toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

    </div>
  );
};
