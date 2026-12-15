import React, { useState, useEffect } from 'react';
import {
  Award, Plus, Gift, Check, X, ShieldAlert, Sparkles, Coins,
  History, Settings, Trash2, Edit3, ToggleLeft, ToggleRight, ArrowUpRight, ArrowDownLeft
} from 'lucide-react';
import { Customer, LoyaltyReward, LoyaltyConfigData, LoyaltyLedgerItem } from '../../types';

interface Props {
  customers?: Customer[];
  onRefresh: () => void;
}

export const LoyaltyConfig: React.FC<Props> = ({ customers = [], onRefresh }) => {
  const safeCustomers = Array.isArray(customers) ? customers : [];
  const [activeTab, setActiveTab] = useState<'EARNING' | 'REDEMPTION' | 'REWARDS' | 'BONUS' | 'LEDGER'>('EARNING');

  // Config state
  const [config, setConfig] = useState<LoyaltyConfigData>({
    earn_entertainment: 10,
    earn_cafe: 5,
    earn_membership: 20,
    earn_default: 1,
    spend_per_point_unit: 100,
    redeem_ratio: 2,
    min_points_redeem: 100,
    max_points_bill: 1000,
    redemption_category: 'BOTH',
    bonus_first_visit: 50,
    bonus_birthday: 100,
    bonus_membership: 100
  });

  const [rewards, setRewards] = useState<LoyaltyReward[]>([]);
  const [isSavingConfig, setIsSavingConfig] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  // Rewards modal state
  const [showRewardModal, setShowRewardModal] = useState(false);
  const [editingReward, setEditingReward] = useState<LoyaltyReward | null>(null);
  const [rewardTitle, setRewardTitle] = useState('');
  const [rewardDesc, setRewardDesc] = useState('');
  const [rewardPoints, setRewardPoints] = useState(100);
  const [rewardValue, setRewardValue] = useState(50);
  const [rewardCategory, setRewardCategory] = useState<'BOTH' | 'CAFE' | 'ENTERTAINMENT'>('BOTH');
  const [rewardExpiry, setRewardExpiry] = useState<number | ''>('');

  // Customer ledger & adjust state
  const [selectedCustomerId, setSelectedCustomerId] = useState<number | null>(safeCustomers[0]?.id || null);
  const [customerLedger, setCustomerLedger] = useState<LoyaltyLedgerItem[]>([]);
  const [customerAccount, setCustomerAccount] = useState<any | null>(null);
  const [showAdjustModal, setShowAdjustModal] = useState(false);
  const [adjustPoints, setAdjustPoints] = useState(50);
  const [adjustReason, setAdjustReason] = useState('');

  const fetchLoyaltyConfig = async () => {
    try {
      const res = await fetch('/api/loyalty/config').then(r => r.json());
      if (res.success) {
        setConfig(res.config);
        setRewards(res.rewards || []);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const fetchCustomerLedger = async (cId: number) => {
    try {
      const res = await fetch(`/api/loyalty/ledger/${cId}`).then(r => r.json());
      if (res.success) {
        setCustomerLedger(res.transactions || []);
        setCustomerAccount(res.account);
      }
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    fetchLoyaltyConfig();
  }, []);

  useEffect(() => {
    if (selectedCustomerId) {
      fetchCustomerLedger(selectedCustomerId);
    }
  }, [selectedCustomerId]);

  const handleSaveConfig = async () => {
    setIsSavingConfig(true);
    try {
      const res = await fetch('/api/loyalty/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(config)
      }).then(r => r.json());

      if (res.success) {
        setSaveSuccess(true);
        setTimeout(() => setSaveSuccess(false), 2500);
        fetchLoyaltyConfig();
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsSavingConfig(false);
    }
  };

  const handleOpenNewReward = () => {
    setEditingReward(null);
    setRewardTitle('');
    setRewardDesc('');
    setRewardPoints(100);
    setRewardValue(50);
    setRewardCategory('BOTH');
    setRewardExpiry('');
    setShowRewardModal(true);
  };

  const handleOpenEditReward = (rew: LoyaltyReward) => {
    setEditingReward(rew);
    setRewardTitle(rew.title);
    setRewardDesc(rew.description || '');
    setRewardPoints(rew.points_required);
    setRewardValue(rew.reward_value);
    setRewardCategory(rew.category_restriction as any || 'BOTH');
    setRewardExpiry(rew.expiry_days || '');
    setShowRewardModal(true);
  };

  const handleSaveReward = async () => {
    if (!rewardTitle || !rewardPoints || !rewardValue) return;
    try {
      if (editingReward) {
        // Update
        await fetch(`/api/loyalty/rewards/${editingReward.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: rewardTitle,
            description: rewardDesc,
            points_required: Number(rewardPoints),
            reward_value: Number(rewardValue),
            category_restriction: rewardCategory,
            expiry_days: rewardExpiry ? Number(rewardExpiry) : null
          })
        });
      } else {
        // Create
        await fetch('/api/loyalty/rewards', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: rewardTitle,
            description: rewardDesc,
            points_required: Number(rewardPoints),
            reward_value: Number(rewardValue),
            category_restriction: rewardCategory,
            expiry_days: rewardExpiry ? Number(rewardExpiry) : null
          })
        });
      }
      setShowRewardModal(false);
      fetchLoyaltyConfig();
    } catch (e) {
      console.error(e);
    }
  };

  const handleToggleReward = async (id: number) => {
    try {
      await fetch(`/api/loyalty/rewards/${id}/toggle`, { method: 'POST' });
      fetchLoyaltyConfig();
    } catch (e) {
      console.error(e);
    }
  };

  const handleArchiveReward = async (id: number) => {
    if (!confirm('Are you sure you want to archive this reward voucher? Historical bills will not be affected.')) return;
    try {
      await fetch(`/api/loyalty/rewards/${id}/archive`, { method: 'POST' });
      fetchLoyaltyConfig();
    } catch (e) {
      console.error(e);
    }
  };

  const handleAdjustSubmit = async () => {
    if (!selectedCustomerId || !adjustReason.trim()) return;
    try {
      await fetch('/api/loyalty/adjust', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerId: selectedCustomerId,
          pointsDelta: Number(adjustPoints),
          reason: adjustReason.trim()
        })
      });
      setShowAdjustModal(false);
      setAdjustReason('');
      fetchCustomerLedger(selectedCustomerId);
      onRefresh();
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <div className="space-y-6 select-none">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-4 pb-4 border-b border-gray-200">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Loyalty &amp; Rewards Engine</h2>
          <p className="text-xs text-gray-500 mt-0.5">
            Configure category spend-to-points rules, instant vouchers, bonus points, and inspect tamper-proof ledgers
          </p>
        </div>

        {activeTab !== 'LEDGER' && activeTab !== 'REWARDS' && (
          <button
            onClick={handleSaveConfig}
            disabled={isSavingConfig}
            className="px-4 py-2 rounded-lg bg-[#D9232E] hover:bg-[#B91C26] disabled:opacity-50 text-white font-bold text-xs shadow-xs flex items-center space-x-1.5 transition-colors cursor-pointer"
          >
            <Check className="w-4 h-4" />
            <span>{isSavingConfig ? 'Saving...' : saveSuccess ? 'Saved!' : 'Save Loyalty Settings'}</span>
          </button>
        )}
      </div>

      {/* Tabs */}
      <div className="flex items-center space-x-2 border-b border-gray-200 pb-3 overflow-x-auto">
        {[
          { id: 'EARNING', label: 'Point Earning Rates', icon: Coins },
          { id: 'REDEMPTION', label: 'Redemption & Caps', icon: Award },
          { id: 'REWARDS', label: 'Reward Vouchers Catalog', icon: Gift },
          { id: 'BONUS', label: 'Bonus Rules', icon: Sparkles },
          { id: 'LEDGER', label: 'Customer Ledger & Audit', icon: History }
        ].map(tab => {
          const Icon = tab.icon;
          const isSelected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center space-x-1.5 transition-colors cursor-pointer whitespace-nowrap ${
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

      {/* TAB 1: POINT EARNING RATES */}
      {activeTab === 'EARNING' && (
        <div className="space-y-6">
          <div className="bg-white border border-gray-200 rounded-xl p-6 space-y-5 shadow-xs">
            <div>
              <h3 className="text-sm font-bold text-gray-900">Category-Specific Point Earning Rates</h3>
              <p className="text-xs text-gray-500 mt-0.5">
                Set how many loyalty points are credited for every ₹ spent in each department
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="p-4 bg-gray-50 rounded-xl border border-gray-200 space-y-2">
                <div className="flex justify-between items-center">
                  <label className="text-xs font-bold text-gray-900">Entertainment &amp; Gaming Sessions</label>
                  <span className="text-[11px] font-mono text-[#D9232E] font-bold">
                    ₹{config.spend_per_point_unit} spent = {config.earn_entertainment} pts
                  </span>
                </div>
                <div className="flex items-center space-x-3">
                  <input
                    type="number"
                    step="0.5"
                    value={config.earn_entertainment}
                    onChange={e => setConfig({ ...config, earn_entertainment: Number(e.target.value) })}
                    className="w-24 px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm font-mono font-bold text-gray-900 focus:outline-none focus:border-[#D9232E]"
                  />
                  <span className="text-xs text-gray-600">Points earned per ₹{config.spend_per_point_unit}</span>
                </div>
                <span className="text-[10px] text-gray-400 block">Applies to PS5, Billiards, Simulators, and RC tracks</span>
              </div>

              <div className="p-4 bg-gray-50 rounded-xl border border-gray-200 space-y-2">
                <div className="flex justify-between items-center">
                  <label className="text-xs font-bold text-gray-900">Artisan Café &amp; Snack Orders</label>
                  <span className="text-[11px] font-mono text-[#D9232E] font-bold">
                    ₹{config.spend_per_point_unit} spent = {config.earn_cafe} pts
                  </span>
                </div>
                <div className="flex items-center space-x-3">
                  <input
                    type="number"
                    step="0.5"
                    value={config.earn_cafe}
                    onChange={e => setConfig({ ...config, earn_cafe: Number(e.target.value) })}
                    className="w-24 px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm font-mono font-bold text-gray-900 focus:outline-none focus:border-[#D9232E]"
                  />
                  <span className="text-xs text-gray-600">Points earned per ₹{config.spend_per_point_unit}</span>
                </div>
                <span className="text-[10px] text-gray-400 block">Applies to all coffees, cold brews, fries, and food items</span>
              </div>

              <div className="p-4 bg-gray-50 rounded-xl border border-gray-200 space-y-2">
                <div className="flex justify-between items-center">
                  <label className="text-xs font-bold text-gray-900">Membership Subscription Purchases</label>
                  <span className="text-[11px] font-mono text-[#D9232E] font-bold">
                    ₹{config.spend_per_point_unit} spent = {config.earn_membership} pts
                  </span>
                </div>
                <div className="flex items-center space-x-3">
                  <input
                    type="number"
                    step="0.5"
                    value={config.earn_membership}
                    onChange={e => setConfig({ ...config, earn_membership: Number(e.target.value) })}
                    className="w-24 px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm font-mono font-bold text-gray-900 focus:outline-none focus:border-[#D9232E]"
                  />
                  <span className="text-xs text-gray-600">Points earned per ₹{config.spend_per_point_unit}</span>
                </div>
                <span className="text-[10px] text-gray-400 block">Applies when customer purchases Privilege or VIP plans</span>
              </div>

              <div className="p-4 bg-gray-50 rounded-xl border border-gray-200 space-y-2">
                <div className="flex justify-between items-center">
                  <label className="text-xs font-bold text-gray-900">Base Currency Unit (₹)</label>
                  <span className="text-[11px] font-mono text-gray-500 font-bold">Rupee Base</span>
                </div>
                <div className="flex items-center space-x-3">
                  <input
                    type="number"
                    value={config.spend_per_point_unit}
                    onChange={e => setConfig({ ...config, spend_per_point_unit: Number(e.target.value) })}
                    className="w-24 px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm font-mono font-bold text-gray-900 focus:outline-none focus:border-[#D9232E]"
                  />
                  <span className="text-xs text-gray-600">₹ spent unit (Default: ₹100)</span>
                </div>
                <span className="text-[10px] text-gray-400 block">Denominator used to calculate proportional points</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: REDEMPTION RULES & LIMITS */}
      {activeTab === 'REDEMPTION' && (
        <div className="bg-white border border-gray-200 rounded-xl p-6 space-y-5 shadow-xs">
          <div>
            <h3 className="text-sm font-bold text-gray-900">Point Conversion &amp; Bill Redemption Limits</h3>
            <p className="text-xs text-gray-500 mt-0.5">Control points value, minimum threshold, and maximum allowed deduction</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="p-4 bg-gray-50 rounded-xl border border-gray-200 space-y-2">
              <label className="block text-xs font-bold text-gray-900">Points required for ₹1 Discount Value</label>
              <div className="flex items-center space-x-3">
                <input
                  type="number"
                  step="0.1"
                  value={config.redeem_ratio}
                  onChange={e => setConfig({ ...config, redeem_ratio: Number(e.target.value) })}
                  className="w-24 px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm font-mono font-bold text-gray-900 focus:outline-none focus:border-[#D9232E]"
                />
                <span className="text-xs text-gray-600">Points = ₹1 (e.g. 2 pts = ₹1 discount)</span>
              </div>
              <span className="text-[11px] text-gray-400 block">Example: 100 points = ₹{(100 / (config.redeem_ratio || 1)).toFixed(2)} off</span>
            </div>

            <div className="p-4 bg-gray-50 rounded-xl border border-gray-200 space-y-2">
              <label className="block text-xs font-bold text-gray-900">Minimum Points Required to Redeem</label>
              <div className="flex items-center space-x-3">
                <input
                  type="number"
                  value={config.min_points_redeem}
                  onChange={e => setConfig({ ...config, min_points_redeem: Number(e.target.value) })}
                  className="w-24 px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm font-mono font-bold text-gray-900 focus:outline-none focus:border-[#D9232E]"
                />
                <span className="text-xs text-gray-600">Points minimum threshold</span>
              </div>
              <span className="text-[11px] text-gray-400 block">Customers cannot redeem until reaching this balance</span>
            </div>

            <div className="p-4 bg-gray-50 rounded-xl border border-gray-200 space-y-2">
              <label className="block text-xs font-bold text-gray-900">Maximum Points Redeemable per Bill</label>
              <div className="flex items-center space-x-3">
                <input
                  type="number"
                  value={config.max_points_bill}
                  onChange={e => setConfig({ ...config, max_points_bill: Number(e.target.value) })}
                  className="w-24 px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm font-mono font-bold text-gray-900 focus:outline-none focus:border-[#D9232E]"
                />
                <span className="text-xs text-gray-600">Cap per single invoice</span>
              </div>
              <span className="text-[11px] text-gray-400 block">Caps liability on a single checkout</span>
            </div>

            <div className="p-4 bg-gray-50 rounded-xl border border-gray-200 space-y-2">
              <label className="block text-xs font-bold text-gray-900">Redemption Category Applicability</label>
              <select
                value={config.redemption_category}
                onChange={e => setConfig({ ...config, redemption_category: e.target.value })}
                className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs font-semibold text-gray-900 focus:outline-none focus:border-[#D9232E]"
              >
                <option value="BOTH">Both Entertainment &amp; Café Items</option>
                <option value="ENTERTAINMENT">Entertainment &amp; Gaming Sessions Only</option>
                <option value="CAFE">Café Orders Only</option>
              </select>
              <span className="text-[11px] text-gray-400 block">Controls which bill lines can be discounted by points</span>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: REWARD VOUCHERS CATALOG */}
      {activeTab === 'REWARDS' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-gray-900">Configured Reward Vouchers</h3>
              <p className="text-xs text-gray-500 mt-0.5">
                Pre-defined point discount vouchers available for staff to redeem on the POS register
              </p>
            </div>

            <button
              onClick={handleOpenNewReward}
              className="px-3.5 py-2 rounded-lg bg-[#D9232E] hover:bg-[#B91C26] text-white font-semibold text-xs shadow-xs flex items-center space-x-1.5 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Reward Voucher</span>
            </button>
          </div>

          <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-gray-50 text-gray-600 font-semibold uppercase text-[11px] border-b border-gray-200 tracking-wider">
                  <tr>
                    <th className="py-3 px-4">Voucher Title</th>
                    <th className="py-3 px-4 text-center">Points Required</th>
                    <th className="py-3 px-4 text-center">Discount Value</th>
                    <th className="py-3 px-4">Applicable To</th>
                    <th className="py-3 px-4 text-center">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {rewards.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-xs text-gray-400">
                        No reward vouchers configured yet. Click "Add Reward Voucher" above.
                      </td>
                    </tr>
                  ) : (
                    rewards.map(rew => (
                      <tr key={rew.id} className="hover:bg-gray-50/80 transition-colors">
                        <td className="py-3.5 px-4">
                          <span className="font-bold text-gray-900 block">{rew.title}</span>
                          {rew.description && <span className="text-[11px] text-gray-500 block">{rew.description}</span>}
                        </td>
                        <td className="py-3.5 px-4 text-center font-mono font-bold text-amber-700 text-sm">
                          {rew.points_required} pts
                        </td>
                        <td className="py-3.5 px-4 text-center font-mono font-bold text-emerald-700 text-sm">
                          ₹{rew.reward_value.toFixed(2)} Off
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-gray-100 text-gray-700">
                            {rew.category_restriction === 'BOTH' ? 'Cafe + Gaming' : rew.category_restriction}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            rew.is_active ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-gray-100 text-gray-500'
                          }`}>
                            {rew.is_active ? 'ACTIVE' : 'DISABLED'}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right space-x-1.5">
                          <button
                            onClick={() => handleToggleReward(rew.id)}
                            className="p-1.5 text-gray-500 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors cursor-pointer"
                            title={rew.is_active ? 'Deactivate' : 'Activate'}
                          >
                            {rew.is_active ? <ToggleRight className="w-4 h-4 text-emerald-600" /> : <ToggleLeft className="w-4 h-4" />}
                          </button>
                          <button
                            onClick={() => handleOpenEditReward(rew)}
                            className="p-1.5 text-gray-500 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors cursor-pointer"
                            title="Edit Reward"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleArchiveReward(rew.id)}
                            className="p-1.5 text-gray-400 hover:text-[#D9232E] hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                            title="Archive Reward"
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
        </div>
      )}

      {/* TAB 4: BONUS POINTS RULES */}
      {activeTab === 'BONUS' && (
        <div className="bg-white border border-gray-200 rounded-xl p-6 space-y-5 shadow-xs">
          <div>
            <h3 className="text-sm font-bold text-gray-900">Automated Bonus Points Triggers</h3>
            <p className="text-xs text-gray-500 mt-0.5">Award free bonus points automatically on milestones and promotions</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="p-4 bg-gray-50 rounded-xl border border-gray-200 space-y-2">
              <label className="block text-xs font-bold text-gray-900">First Visit / New Customer Bonus</label>
              <div className="flex items-center space-x-2">
                <input
                  type="number"
                  value={config.bonus_first_visit}
                  onChange={e => setConfig({ ...config, bonus_first_visit: Number(e.target.value) })}
                  className="w-24 px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm font-mono font-bold text-gray-900 focus:outline-none focus:border-[#D9232E]"
                />
                <span className="text-xs text-gray-600">Points credited</span>
              </div>
              <span className="text-[11px] text-gray-400 block">Granted automatically on first completed bill</span>
            </div>

            <div className="p-4 bg-gray-50 rounded-xl border border-gray-200 space-y-2">
              <label className="block text-xs font-bold text-gray-900">Birthday Month Special Bonus</label>
              <div className="flex items-center space-x-2">
                <input
                  type="number"
                  value={config.bonus_birthday}
                  onChange={e => setConfig({ ...config, bonus_birthday: Number(e.target.value) })}
                  className="w-24 px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm font-mono font-bold text-gray-900 focus:outline-none focus:border-[#D9232E]"
                />
                <span className="text-xs text-gray-600">Points credited</span>
              </div>
              <span className="text-[11px] text-gray-400 block">Surprise gift points during birthday visits</span>
            </div>

            <div className="p-4 bg-gray-50 rounded-xl border border-gray-200 space-y-2">
              <label className="block text-xs font-bold text-gray-900">Membership Purchase Welcome Bonus</label>
              <div className="flex items-center space-x-2">
                <input
                  type="number"
                  value={config.bonus_membership}
                  onChange={e => setConfig({ ...config, bonus_membership: Number(e.target.value) })}
                  className="w-24 px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm font-mono font-bold text-gray-900 focus:outline-none focus:border-[#D9232E]"
                />
                <span className="text-xs text-gray-600">Points credited</span>
              </div>
              <span className="text-[11px] text-gray-400 block">Bonus points granted upon subscription purchase</span>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: CUSTOMER LEDGER & MANUAL ADJUSTMENT */}
      {activeTab === 'LEDGER' && (
        <div className="space-y-5">
          <div className="bg-white border border-gray-200 rounded-xl p-5 space-y-4 shadow-xs">
            <div className="flex items-center justify-between flex-wrap gap-4 pb-3 border-b border-gray-100">
              <div className="flex items-center space-x-3">
                <label className="text-xs font-bold text-gray-700">Select Customer Profile:</label>
                <select
                  value={selectedCustomerId || ''}
                  onChange={e => setSelectedCustomerId(Number(e.target.value))}
                  className="px-3 py-1.5 bg-white border border-gray-200 rounded-lg text-xs text-gray-900 font-semibold focus:outline-none focus:border-[#D9232E]"
                >
                  {customers.map(c => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.phone})
                    </option>
                  ))}
                </select>
              </div>

              {customerAccount && (
                <div className="flex items-center space-x-4">
                  <div className="text-right">
                    <span className="text-[11px] text-gray-500 block">Current Balance</span>
                    <span className="text-base font-black font-mono text-[#D9232E]">
                      {customerAccount.points_balance || 0} pts
                    </span>
                  </div>
                  <button
                    onClick={() => setShowAdjustModal(true)}
                    className="px-3.5 py-1.5 rounded-lg bg-white hover:bg-gray-50 text-gray-800 border border-gray-200 text-xs font-semibold shadow-xs transition-colors cursor-pointer"
                  >
                    Adjust Points (+/-)
                  </button>
                </div>
              )}
            </div>

            {/* Transaction Ledger Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-gray-50 text-gray-600 font-semibold uppercase text-[11px] border-b border-gray-200 tracking-wider">
                  <tr>
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3">Description</th>
                    <th className="py-2.5 px-3 text-center">Type</th>
                    <th className="py-2.5 px-3 text-right">Points Earned</th>
                    <th className="py-2.5 px-3 text-right">Points Redeemed</th>
                    <th className="py-2.5 px-3 text-right">Balance After</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 font-mono">
                  {customerLedger.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-xs text-gray-400 font-sans">
                        No points movements recorded for this customer yet.
                      </td>
                    </tr>
                  ) : (
                    customerLedger.map(tx => (
                      <tr key={tx.id} className="hover:bg-gray-50/80 transition-colors">
                        <td className="py-3 px-3 text-gray-500">
                          {new Date(tx.date).toLocaleDateString()} {new Date(tx.date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </td>
                        <td className="py-3 px-3 font-sans font-medium text-gray-800">
                          {tx.description}
                        </td>
                        <td className="py-3 px-3 text-center font-sans">
                          <span className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-bold ${
                            tx.type === 'EARNED' || tx.type === 'BONUS'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : tx.type === 'REDEEMED'
                              ? 'bg-red-50 text-[#D9232E] border border-red-200'
                              : 'bg-gray-100 text-gray-600'
                          }`}>
                            {tx.type}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right font-bold text-emerald-600">
                          {tx.points_earned > 0 ? `+${tx.points_earned}` : '—'}
                        </td>
                        <td className="py-3 px-3 text-right font-bold text-[#D9232E]">
                          {tx.points_redeemed > 0 ? `-${tx.points_redeemed}` : '—'}
                        </td>
                        <td className="py-3 px-3 text-right font-black text-gray-900">
                          {tx.balance} pts
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* CREATE / EDIT REWARD MODAL */}
      {showRewardModal && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-gray-200 rounded-2xl w-full max-w-md p-6 space-y-4 shadow-xl">
            <div className="flex justify-between items-center pb-3 border-b border-gray-100">
              <div>
                <h3 className="font-bold text-base text-gray-900">
                  {editingReward ? 'Edit Reward Voucher' : 'Create Reward Voucher'}
                </h3>
                <p className="text-xs text-gray-500">Configure point value and redemption perk</p>
              </div>
              <button onClick={() => setShowRewardModal(false)} className="p-1 text-gray-400 hover:text-gray-600 rounded-lg hover:bg-gray-100 transition-colors cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-gray-700 mb-1 font-semibold">Voucher Title *</label>
                <input
                  type="text"
                  placeholder="e.g. ₹150 Off Gamer Voucher"
                  value={rewardTitle}
                  onChange={e => setRewardTitle(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-gray-900 focus:outline-none focus:border-[#D9232E]"
                />
              </div>

              <div>
                <label className="block text-gray-700 mb-1 font-semibold">Short Description</label>
                <input
                  type="text"
                  placeholder="e.g. Redeem 250 points for ₹150 instant discount"
                  value={rewardDesc}
                  onChange={e => setRewardDesc(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-gray-900 focus:outline-none focus:border-[#D9232E]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-gray-700 mb-1 font-semibold">Points Required *</label>
                  <input
                    type="number"
                    value={rewardPoints}
                    onChange={e => setRewardPoints(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-gray-900 font-mono focus:outline-none focus:border-[#D9232E]"
                  />
                </div>
                <div>
                  <label className="block text-gray-700 mb-1 font-semibold">Discount Value (₹) *</label>
                  <input
                    type="number"
                    value={rewardValue}
                    onChange={e => setRewardValue(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-gray-900 font-mono focus:outline-none focus:border-[#D9232E]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-gray-700 mb-1 font-semibold">Applicable Category</label>
                <select
                  value={rewardCategory}
                  onChange={e => setRewardCategory(e.target.value as any)}
                  className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-gray-900 focus:outline-none focus:border-[#D9232E]"
                >
                  <option value="BOTH">Both Entertainment &amp; Café</option>
                  <option value="ENTERTAINMENT">Entertainment Sessions Only</option>
                  <option value="CAFE">Café Items Only</option>
                </select>
              </div>

              <div>
                <label className="block text-gray-700 mb-1 font-semibold">Expiry Days (Optional)</label>
                <input
                  type="number"
                  placeholder="Leave blank for no expiry"
                  value={rewardExpiry}
                  onChange={e => setRewardExpiry(e.target.value ? Number(e.target.value) : '')}
                  className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-gray-900 font-mono focus:outline-none focus:border-[#D9232E]"
                />
              </div>
            </div>

            <div className="flex justify-end space-x-2 pt-3 border-t border-gray-100">
              <button
                onClick={() => setShowRewardModal(false)}
                className="px-4 py-2 text-xs text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg font-medium transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                disabled={!rewardTitle || !rewardPoints || !rewardValue}
                onClick={handleSaveReward}
                className="px-4 py-2 bg-[#D9232E] hover:bg-[#B91C26] disabled:opacity-50 text-white font-bold text-xs rounded-lg shadow-xs transition-colors cursor-pointer"
              >
                {editingReward ? 'Update Voucher' : 'Create Voucher'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MANUAL ADJUST MODAL */}
      {showAdjustModal && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-gray-200 rounded-2xl w-full max-w-md p-6 space-y-4 shadow-xl">
            <div className="flex justify-between items-center pb-3 border-b border-gray-100">
              <div>
                <h3 className="font-bold text-base text-gray-900">Manual Points Adjustment</h3>
                <p className="text-xs text-gray-500">Credit or debit customer loyalty points</p>
              </div>
              <button onClick={() => setShowAdjustModal(false)} className="p-1 text-gray-400 hover:text-gray-600 rounded-lg hover:bg-gray-100 transition-colors cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-gray-700 mb-1 font-semibold">Points Delta (Positive to add, Negative to deduct)</label>
                <input
                  type="number"
                  value={adjustPoints}
                  onChange={e => setAdjustPoints(Number(e.target.value))}
                  className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-gray-900 font-mono text-sm focus:outline-none focus:border-[#D9232E]"
                />
              </div>

              <div>
                <label className="block text-gray-700 mb-1 font-semibold">Mandatory Audit Reason *</label>
                <input
                  type="text"
                  placeholder="e.g. Venue compensation, promo bonus..."
                  value={adjustReason}
                  onChange={e => setAdjustReason(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-gray-900 focus:outline-none focus:border-[#D9232E]"
                />
              </div>
            </div>

            <div className="flex justify-end space-x-2 pt-3 border-t border-gray-100">
              <button
                onClick={() => setShowAdjustModal(false)}
                className="px-4 py-2 text-xs text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg font-medium transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                disabled={!adjustReason.trim() || adjustPoints === 0}
                onClick={handleAdjustSubmit}
                className="px-4 py-2 bg-[#D9232E] hover:bg-[#B91C26] disabled:opacity-50 text-white font-bold text-xs rounded-lg shadow-xs transition-colors cursor-pointer"
              >
                Confirm Point Movement
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
