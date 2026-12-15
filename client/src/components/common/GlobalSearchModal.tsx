import React, { useState, useEffect } from 'react';
import { Search, X, User, Receipt, Coffee, Settings, ArrowRight } from 'lucide-react';

interface GlobalSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectCustomer: (cust: any) => void;
  onSelectBill: (billId: number) => void;
  onNavigateTab: (tab: string) => void;
}

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({
  isOpen,
  onClose,
  onSelectCustomer,
  onSelectBill,
  onNavigateTab
}) => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<{
    customers: any[];
    bills: any[];
    products: any[];
    settingsLinks: any[];
  }>({
    customers: [],
    bills: [],
    products: [],
    settingsLinks: []
  });
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!query.trim()) {
      setResults({ customers: [], bills: [], products: [], settingsLinks: [] });
      return;
    }

    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const [custRes, billRes, prodRes] = await Promise.all([
          fetch(`/api/customers?query=${encodeURIComponent(query)}&limit=5`).then(r => r.json()),
          fetch(`/api/bills?query=${encodeURIComponent(query)}&limit=5`).then(r => r.json()),
          fetch(`/api/cafe/products`).then(r => r.json())
        ]);

        const filteredProds = (prodRes.products || []).filter((p: any) =>
          p.name.toLowerCase().includes(query.toLowerCase()) ||
          (p.sku && p.sku.toLowerCase().includes(query.toLowerCase()))
        ).slice(0, 4);

        const systemKeywords = [
          { keyword: 'gst', title: 'GST & Tax Rates Configuration', tab: 'ADMIN_GST' },
          { keyword: 'tax', title: 'Tax Settings (CGST, SGST, IGST)', tab: 'ADMIN_GST' },
          { keyword: 'price', title: 'Service Pricing & Models', tab: 'ADMIN_SERVICES' },
          { keyword: 'ps5', title: 'PlayStation 5 Service Settings', tab: 'ADMIN_SERVICES' },
          { keyword: 'happy hour', title: 'Happy Hour Schedules & Rules', tab: 'ADMIN_HAPPY_HOURS' },
          { keyword: 'membership', title: 'Membership Plans & Benefits', tab: 'ADMIN_MEMBERSHIP' },
          { keyword: 'points', title: 'Loyalty Points Earning & Redemption', tab: 'ADMIN_LOYALTY' },
          { keyword: 'receipt', title: 'Receipt Layout & Printer Customization', tab: 'ADMIN_RECEIPT' },
          { keyword: 'closing', title: 'Day Closing & Cash Reconciliation', tab: 'ADMIN_REPORTS' },
          { keyword: 'inventory', title: 'Inventory & Stock History', tab: 'ADMIN_INVENTORY' }
        ];

        const matchingSettings = systemKeywords.filter(k =>
          k.keyword.includes(query.toLowerCase()) || k.title.toLowerCase().includes(query.toLowerCase())
        );

        setResults({
          customers: custRes.customers || [],
          bills: billRes.bills || [],
          products: filteredProds,
          settingsLinks: matchingSettings
        });
      } catch (e) {
        console.error('Search error', e);
      } finally {
        setLoading(false);
      }
    }, 200);

    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-xs z-50 flex items-start justify-center pt-20 px-4 animate-in fade-in select-none">
      <div className="bg-white border border-gray-200 rounded-xl w-full max-w-2xl shadow-2xl overflow-hidden flex flex-col max-h-[80vh]">
        
        {/* Search Input Bar */}
        <div className="p-4 border-b border-gray-200 flex items-center space-x-3 bg-white">
          <Search className="w-5 h-5 text-gray-400 shrink-0" />
          <input
            autoFocus
            type="text"
            placeholder="Search customers, bills, cafe items, or admin settings..."
            value={query}
            onChange={e => setQuery(e.target.value)}
            className="w-full text-sm bg-transparent border-0 focus:outline-none text-gray-900 placeholder-gray-400 font-medium"
          />
          {query && (
            <button onClick={() => setQuery('')} className="text-gray-400 hover:text-gray-600">
              <X className="w-4 h-4" />
            </button>
          )}
          <kbd className="hidden sm:inline-block px-1.5 py-0.5 text-[10px] font-mono bg-gray-100 text-gray-400 border border-gray-200 rounded">
            ESC
          </kbd>
        </div>

        {/* Results Area */}
        <div className="p-4 space-y-4 overflow-y-auto divide-y divide-gray-100">
          {loading && (
            <div className="text-center py-8 text-xs text-gray-400">Searching system...</div>
          )}

          {!loading && !query && (
            <div className="text-center py-8 text-xs text-gray-400">
              Type anything to search customers by phone, bills by invoice number, or settings.
            </div>
          )}

          {/* Customers Section */}
          {results.customers.length > 0 && (
            <div className="pt-2 first:pt-0">
              <span className="text-[10px] uppercase font-bold text-gray-400 tracking-wider block mb-2">
                Customers
              </span>
              <div className="space-y-1">
                {results.customers.map(c => (
                  <div
                    key={c.id}
                    onClick={() => {
                      onSelectCustomer(c);
                      onClose();
                    }}
                    className="p-2.5 rounded-lg hover:bg-gray-50 border border-transparent hover:border-gray-200 cursor-pointer flex items-center justify-between transition-colors"
                  >
                    <div className="flex items-center space-x-3">
                      <div className="w-7 h-7 rounded-full bg-red-50 text-[#D9232E] flex items-center justify-center font-bold text-xs">
                        {c.name ? c.name.charAt(0).toUpperCase() : 'C'}
                      </div>
                      <div>
                        <span className="text-xs font-bold text-gray-900 block">{c.name}</span>
                        <span className="text-[10px] text-gray-400 font-mono">{c.phone}</span>
                      </div>
                    </div>
                    {c.membership_name && (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-[#FDECEC] text-[#D9232E]">
                        {c.membership_name}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Bills Section */}
          {results.bills.length > 0 && (
            <div className="pt-3">
              <span className="text-[10px] uppercase font-bold text-gray-400 tracking-wider block mb-2">
                Invoices &amp; Bills
              </span>
              <div className="space-y-1">
                {results.bills.map(b => (
                  <div
                    key={b.id}
                    onClick={() => {
                      onSelectBill(b.id);
                      onClose();
                    }}
                    className="p-2.5 rounded-lg hover:bg-gray-50 border border-transparent hover:border-gray-200 cursor-pointer flex items-center justify-between transition-colors"
                  >
                    <div className="flex items-center space-x-2.5">
                      <Receipt className="w-4 h-4 text-gray-400" />
                      <div>
                        <span className="text-xs font-bold text-gray-900 font-mono block">{b.invoice_number}</span>
                        <span className="text-[10px] text-gray-400">{b.customer_name || 'Walk-in Guest'}</span>
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="text-xs font-bold text-gray-900 font-mono block">₹{b.grand_total?.toFixed(2)}</span>
                      <span className="text-[10px] font-semibold text-emerald-600 uppercase">{b.status}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Settings Section */}
          {results.settingsLinks.length > 0 && (
            <div className="pt-3">
              <span className="text-[10px] uppercase font-bold text-gray-400 tracking-wider block mb-2">
                System Settings
              </span>
              <div className="space-y-1">
                {results.settingsLinks.map((s, idx) => (
                  <div
                    key={idx}
                    onClick={() => {
                      onNavigateTab(s.tab);
                      onClose();
                    }}
                    className="p-2.5 rounded-lg hover:bg-gray-50 border border-transparent hover:border-gray-200 cursor-pointer flex items-center justify-between transition-colors"
                  >
                    <div className="flex items-center space-x-2.5">
                      <Settings className="w-4 h-4 text-[#D9232E]" />
                      <span className="text-xs font-semibold text-gray-800">{s.title}</span>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 text-gray-400" />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

      </div>
    </div>
  );
};
