import React, { useState, useEffect } from 'react';
import { Coffee, Plus, Edit2, Archive, Check, X, Tag, Sliders, Trash2, RotateCcw, AlertTriangle, Layers } from 'lucide-react';
import { CafeProduct, CafeCategory, ModifierGroup, ModifierOption } from '../../types';

export const CafeProductsConfig: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'CATALOG' | 'MODIFIERS'>('CATALOG');
  const [products, setProducts] = useState<CafeProduct[]>([]);
  const [categories, setCategories] = useState<CafeCategory[]>([]);
  const [modifierGroups, setModifierGroups] = useState<(ModifierGroup & { linked_products_count?: number })[]>([]);
  const [showArchived, setShowArchived] = useState(false);

  // Product Modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingProduct, setEditingProduct] = useState<CafeProduct | null>(null);
  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [categoryId, setCategoryId] = useState<number>(1);
  const [price, setPrice] = useState(99);
  const [costPrice, setCostPrice] = useState(30);
  const [taxRate, setTaxRate] = useState(5.0);
  const [kitchenStation, setKitchenStation] = useState<'BAR' | 'KITCHEN'>('KITCHEN');
  const [trackInventory, setTrackInventory] = useState(true);
  const [initialStock, setInitialStock] = useState(50);
  const [selectedGroupIds, setSelectedGroupIds] = useState<number[]>([]);

  // Quick Link Modal for Product
  const [linkingProduct, setLinkingProduct] = useState<CafeProduct | null>(null);
  const [quickLinkedGroupIds, setQuickLinkedGroupIds] = useState<number[]>([]);

  // Group Modal
  const [isGroupModalOpen, setIsGroupModalOpen] = useState(false);
  const [editingGroup, setEditingGroup] = useState<ModifierGroup | null>(null);
  const [groupName, setGroupName] = useState('');
  const [groupDescription, setGroupDescription] = useState('');
  const [groupSelectionType, setGroupSelectionType] = useState<'SINGLE' | 'MULTIPLE'>('SINGLE');
  const [groupMinSelections, setGroupMinSelections] = useState(0);
  const [groupMaxSelections, setGroupMaxSelections] = useState(1);
  const [groupIsMandatory, setGroupIsMandatory] = useState(false);
  const [groupError, setGroupError] = useState('');

  // Option Modal
  const [isOptionModalOpen, setIsOptionModalOpen] = useState(false);
  const [targetGroupId, setTargetGroupId] = useState<number | null>(null);
  const [editingOption, setEditingOption] = useState<ModifierOption | null>(null);
  const [optionName, setOptionName] = useState('');
  const [optionPrice, setOptionPrice] = useState(20);
  const [optionCostPrice, setOptionCostPrice] = useState(5);
  const [optionIsDefault, setOptionIsDefault] = useState(false);
  const [optionError, setOptionError] = useState('');

  // Inline Modifier Management inside Add/Edit Product modal
  const [modifierAddMode, setModifierAddMode] = useState<'NONE' | 'CHOOSE' | 'LINK_EXISTING' | 'CREATE_NEW'>('NONE');
  const [selectedExistingGroupId, setSelectedExistingGroupId] = useState<number | null>(null);
  const [newModName, setNewModName] = useState('');
  const [newModType, setNewModType] = useState<'SINGLE' | 'MULTIPLE'>('SINGLE');
  const [newModMandatory, setNewModMandatory] = useState(false);
  const [newModOptions, setNewModOptions] = useState<Array<{ name: string; price: number }>>([
    { name: '', price: 0 }
  ]);
  const [newModError, setNewModError] = useState('');

  const fetchAll = async () => {
    try {
      const [pRes, cRes, mRes] = await Promise.all([
        fetch('/api/cafe/products?includeArchived=true').then(r => r.json()),
        fetch('/api/cafe/categories').then(r => r.json()),
        fetch('/api/cafe/modifiers').then(r => r.json())
      ]);
      if (pRes.success) setProducts(pRes.products || []);
      if (cRes.success) setCategories(cRes.categories || []);
      if (mRes.success) setModifierGroups(mRes.modifierGroups || []);
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    fetchAll();
  }, []);

  // PRODUCT HANDLERS
  const handleOpenAdd = () => {
    setName('');
    setSku('');
    setCategoryId(categories[0]?.id || 1);
    setPrice(99);
    setCostPrice(30);
    setTaxRate(5.0);
    setKitchenStation('KITCHEN');
    setTrackInventory(true);
    setInitialStock(50);
    setSelectedGroupIds([]);
    setModifierAddMode('NONE');
    setEditingProduct(null);
    setShowAddModal(true);
  };

  const handleOpenEdit = (p: any) => {
    setEditingProduct(p);
    setName(p.name);
    setSku(p.sku || '');
    setCategoryId(p.category_id);
    setPrice(p.base_price ?? p.price ?? 0);
    setCostPrice(p.cost_price || 0);
    setTaxRate(p.gst_rate ?? p.tax_rate ?? 5.0);
    setKitchenStation(p.kitchen_station);
    setTrackInventory(Boolean(p.track_inventory));
    setSelectedGroupIds((p.modifierGroups || []).map((g: any) => g.id));
    setModifierAddMode('NONE');
    setShowAddModal(true);
  };

  const handleSaveProduct = async () => {
    if (!name || !categoryId) return;
    try {
      const url = editingProduct ? `/api/cafe/products/${editingProduct.id}` : '/api/cafe/products';
      const method = editingProduct ? 'PUT' : 'POST';

      await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category_id: categoryId,
          name,
          sku,
          price: Number(price),
          cost_price: Number(costPrice),
          tax_rate: Number(taxRate),
          kitchen_station: kitchenStation,
          track_inventory: trackInventory ? 1 : 0,
          initial_stock: Number(initialStock),
          modifier_group_ids: selectedGroupIds
        })
      });

      setShowAddModal(false);
      fetchAll();
    } catch (e) {
      console.error(e);
    }
  };

  const handleArchiveProduct = async (id: number) => {
    if (!confirm('Archive this product? It will be hidden from the active POS menu.')) return;
    await fetch(`/api/cafe/products/${id}/archive`, { method: 'POST' });
    fetchAll();
  };

  // INLINE PRODUCT MODIFIER HANDLERS
  const handleLinkExistingModifier = () => {
    if (!selectedExistingGroupId) return;
    if (!selectedGroupIds.includes(selectedExistingGroupId)) {
      setSelectedGroupIds([...selectedGroupIds, selectedExistingGroupId]);
    }
    setModifierAddMode('NONE');
    setSelectedExistingGroupId(null);
  };

  const handleUnlinkModifier = (groupId: number) => {
    setSelectedGroupIds(selectedGroupIds.filter(id => id !== groupId));
  };

  const handleCreateInlineModifier = async () => {
    if (!newModName.trim()) {
      setNewModError('Modifier group title is required.');
      return;
    }
    const validOptions = newModOptions.filter(o => o.name.trim());
    if (validOptions.length === 0) {
      setNewModError('Add at least one option (e.g. Cheese, Extra Patty).');
      return;
    }

    setNewModError('');
    try {
      const gRes = await fetch('/api/cafe/modifiers/groups', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newModName.trim(),
          selection_type: newModType,
          is_mandatory: newModMandatory ? 1 : 0,
          min_selections: newModMandatory ? 1 : 0,
          max_selections: newModType === 'SINGLE' ? 1 : 5
        })
      }).then(r => r.json());

      if (!gRes.success) throw new Error(gRes.error || 'Failed to create modifier group.');
      const newGroupId = gRes.groupId;

      // Add options
      for (const opt of validOptions) {
        await fetch('/api/cafe/modifiers/options', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            group_id: newGroupId,
            name: opt.name.trim(),
            price: Number(opt.price) || 0
          })
        });
      }

      await fetchAll();
      setSelectedGroupIds([...selectedGroupIds, newGroupId]);
      setModifierAddMode('NONE');
      setNewModName('');
      setNewModOptions([{ name: '', price: 0 }]);
    } catch (err: any) {
      setNewModError(err.message || 'Error creating modifier.');
    }
  };

  // QUICK LINK HANDLERS
  const handleOpenQuickLink = (p: CafeProduct) => {
    setLinkingProduct(p);
    setQuickLinkedGroupIds((p.modifierGroups || []).map(g => g.id));
  };

  const handleSaveQuickLinks = async () => {
    if (!linkingProduct) return;
    try {
      await fetch(`/api/cafe/products/${linkingProduct.id}/modifiers`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ modifierGroupIds: quickLinkedGroupIds })
      });
      setLinkingProduct(null);
      fetchAll();
    } catch (e) {
      console.error(e);
    }
  };

  // GROUP HANDLERS
  const handleOpenAddGroup = () => {
    setEditingGroup(null);
    setGroupName('');
    setGroupDescription('');
    setGroupSelectionType('SINGLE');
    setGroupMinSelections(0);
    setGroupMaxSelections(1);
    setGroupIsMandatory(false);
    setGroupError('');
    setIsGroupModalOpen(true);
  };

  const handleOpenEditGroup = (g: ModifierGroup) => {
    setEditingGroup(g);
    setGroupName(g.name);
    setGroupDescription(g.description || '');
    setGroupSelectionType(g.selection_type);
    setGroupMinSelections(g.min_selections || 0);
    setGroupMaxSelections(g.max_selections || 1);
    setGroupIsMandatory(Boolean(g.is_mandatory));
    setGroupError('');
    setIsGroupModalOpen(true);
  };

  const handleSaveGroup = async () => {
    if (!groupName.trim()) {
      setGroupError('Group name is required.');
      return;
    }

    try {
      const payload = {
        name: groupName.trim(),
        description: groupDescription.trim(),
        selection_type: groupSelectionType,
        min_selections: Number(groupMinSelections) || 0,
        max_selections: Number(groupMaxSelections) || 1,
        is_mandatory: groupIsMandatory ? 1 : 0
      };

      if (editingGroup) {
        const res = await fetch(`/api/cafe/modifiers/groups/${editingGroup.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        }).then(r => r.json());
        if (!res.success) {
          setGroupError(res.error || 'Failed to update group.');
          return;
        }
      } else {
        const res = await fetch('/api/cafe/modifiers/groups', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        }).then(r => r.json());
        if (!res.success) {
          setGroupError(res.error || 'Failed to create group.');
          return;
        }
      }

      setIsGroupModalOpen(false);
      fetchAll();
    } catch (e: any) {
      setGroupError(e.message || 'Error saving group.');
    }
  };

  const handleDeleteGroup = async (groupId: number) => {
    if (!confirm('Archive this customisation group? It will be removed from future orders, but past invoices are preserved.')) return;
    try {
      await fetch(`/api/cafe/modifiers/groups/${groupId}`, { method: 'DELETE' });
      fetchAll();
    } catch (e) {
      console.error(e);
    }
  };

  // OPTION HANDLERS
  const handleOpenAddOption = (groupId: number) => {
    setTargetGroupId(groupId);
    setEditingOption(null);
    setOptionName('');
    setOptionPrice(20);
    setOptionCostPrice(5);
    setOptionIsDefault(false);
    setOptionError('');
    setIsOptionModalOpen(true);
  };

  const handleOpenEditOption = (groupId: number, opt: ModifierOption) => {
    setTargetGroupId(groupId);
    setEditingOption(opt);
    setOptionName(opt.name);
    setOptionPrice(opt.price);
    setOptionCostPrice(opt.cost_price || 0);
    setOptionIsDefault(Boolean(opt.is_default));
    setOptionError('');
    setIsOptionModalOpen(true);
  };

  const handleSaveOption = async () => {
    if (!optionName.trim()) {
      setOptionError('Option name is required.');
      return;
    }
    const numPrice = Number(optionPrice);
    if (isNaN(numPrice) || numPrice < 0) {
      setOptionError('Please enter a valid price (₹ >= 0).');
      return;
    }

    try {
      const payload = {
        group_id: targetGroupId,
        name: optionName.trim(),
        price: numPrice,
        cost_price: Number(optionCostPrice) || 0,
        is_default: optionIsDefault ? 1 : 0
      };

      if (editingOption) {
        const res = await fetch(`/api/cafe/modifiers/options/${editingOption.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        }).then(r => r.json());
        if (!res.success) {
          setOptionError(res.error || 'Failed to update option.');
          return;
        }
      } else {
        const res = await fetch('/api/cafe/modifiers/options', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        }).then(r => r.json());
        if (!res.success) {
          setOptionError(res.error || 'Failed to add option.');
          return;
        }
      }

      setIsOptionModalOpen(false);
      fetchAll();
    } catch (e: any) {
      setOptionError(e.message || 'Error saving option.');
    }
  };

  const handleDeleteOption = async (optionId: number) => {
    if (!confirm('Archive this option?')) return;
    try {
      await fetch(`/api/cafe/modifiers/options/${optionId}`, { method: 'DELETE' });
      fetchAll();
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <div className="space-y-6 select-none">
      {/* Top Navigation Tabs */}
      <div className="flex items-center space-x-2 border-b border-gray-200 pb-3">
        <button
          onClick={() => setActiveTab('CATALOG')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center space-x-2 ${
            activeTab === 'CATALOG'
              ? 'bg-[#84353F] text-white shadow-xs'
              : 'bg-white text-gray-700 hover:bg-gray-100 border border-gray-200'
          }`}
        >
          <Coffee className="w-3.5 h-3.5" />
          <span>Menu Products Catalog</span>
          <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono ${
            activeTab === 'CATALOG' ? 'bg-white/20 text-white' : 'bg-gray-100 text-gray-600'
          }`}>
            {products.length}
          </span>
        </button>
        <button
          onClick={() => setActiveTab('MODIFIERS')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center space-x-2 ${
            activeTab === 'MODIFIERS'
              ? 'bg-[#84353F] text-white shadow-xs'
              : 'bg-white text-gray-700 hover:bg-gray-100 border border-gray-200'
          }`}
        >
          <Sliders className="w-3.5 h-3.5" />
          <span>Menu Customisations &amp; Modifiers</span>
          <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono ${
            activeTab === 'MODIFIERS' ? 'bg-white/20 text-white' : 'bg-gray-100 text-gray-600'
          }`}>
            {modifierGroups.length}
          </span>
        </button>
      </div>

      {/* ================= TAB 1: MENU PRODUCTS CATALOG ================= */}
      {activeTab === 'CATALOG' && (
        <>
          <div className="flex items-center justify-between pb-3 border-b border-gray-200">
            <div>
              <h2 className="text-base font-bold text-gray-900">Café Menu Items &amp; Linked Customisations</h2>
              <p className="text-xs text-gray-500 mt-0.5">Manage items, prices, GST rates, and link customisations per product</p>
            </div>

            <button
              onClick={handleOpenAdd}
              className="px-3.5 py-1.5 rounded-lg bg-[#D9232E] hover:bg-[#B91C26] text-white font-bold text-xs shadow-xs flex items-center space-x-1.5 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>New Menu Product</span>
            </button>
          </div>

          {/* Products Table Card */}
          <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-gray-50 text-gray-500 uppercase font-semibold border-b border-gray-200">
                  <tr>
                    <th className="py-3 px-4">Item Name &amp; SKU</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">Selling Price</th>
                    <th className="py-3 px-4">Cost Price</th>
                    <th className="py-3 px-4">Linked Customisations</th>
                    <th className="py-3 px-4">Station</th>
                    <th className="py-3 px-4">Inventory</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 text-gray-700">
                  {products.map(p => {
                    const linked = p.modifierGroups || [];
                    return (
                      <tr key={p.id} className="hover:bg-gray-50 transition-colors">
                        <td className="py-3 px-4">
                          <span className="font-bold text-gray-900 block">{p.name}</span>
                          <span className="text-[10px] text-gray-400 font-mono">{p.sku || 'NO-SKU'}</span>
                        </td>
                        <td className="py-3 px-4 font-semibold text-gray-600">{p.category_name}</td>
                        <td className="py-3 px-4 font-bold font-mono text-gray-900">₹{((p as any).base_price ?? p.price ?? 0).toFixed(2)}</td>
                        <td className="py-3 px-4 font-mono text-gray-500">₹{(p.cost_price || 0).toFixed(2)}</td>
                        <td className="py-3 px-4">
                          {linked.length > 0 ? (
                            <div className="flex flex-wrap gap-1 max-w-xs">
                              {linked.map(g => (
                                <span key={g.id} className="px-2 py-0.5 rounded-md bg-rose-50 border border-rose-200 text-[#84353F] text-[10px] font-bold">
                                  {g.name}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="text-gray-400 text-[11px] italic">No customisations</span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <span className="px-2 py-0.5 rounded bg-gray-100 text-gray-700 text-[10px] font-bold">
                            {p.kitchen_station}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          {p.track_inventory ? (
                            <span className="font-mono text-xs font-semibold text-gray-800">
                              {p.current_stock ?? '—'} in stock
                            </span>
                          ) : (
                            <span className="text-gray-400">Non-tracked</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                          <button
                            onClick={() => handleOpenQuickLink(p)}
                            className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-[#84353F] border border-rose-200 transition-colors"
                            title="Link / Unlink Customisations for this item"
                          >
                            <Sliders className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleOpenEdit(p)}
                            className="p-1.5 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 transition-colors"
                            title="Edit Product"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleArchiveProduct(p.id)}
                            className="p-1.5 rounded-lg bg-gray-100 hover:bg-red-50 text-gray-500 hover:text-red-700 transition-colors"
                            title="Archive Product"
                          >
                            <Archive className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* ================= TAB 2: MENU CUSTOMISATIONS & MODIFIERS ================= */}
      {activeTab === 'MODIFIERS' && (
        <div className="space-y-6">
          <div className="flex items-center justify-between pb-3 border-b border-gray-200">
            <div>
              <h2 className="text-base font-bold text-gray-900">Menu Customisations &amp; Add-on Modifiers</h2>
              <p className="text-xs text-gray-500 mt-0.5">
                Define customisations (milk options, syrups, toppings, dips), prices, and link or unlink them across menu items.
              </p>
            </div>

            <button
              onClick={handleOpenAddGroup}
              className="px-3.5 py-1.5 rounded-lg bg-[#D9232E] hover:bg-[#B91C26] text-white font-bold text-xs shadow-xs flex items-center space-x-1.5 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>New Customisation Group</span>
            </button>
          </div>

          {/* Groups Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {modifierGroups.length === 0 ? (
              <div className="col-span-2 py-12 text-center bg-white border border-gray-200 rounded-2xl text-xs text-gray-400">
                No customisation groups configured. Click "New Customisation Group" to get started.
              </div>
            ) : (
              modifierGroups.map(group => {
                const options = group.options || [];
                const linkedCount = group.linked_products_count || 0;
                return (
                  <div key={group.id} className="bg-white border border-gray-200 rounded-2xl p-5 shadow-xs flex flex-col justify-between space-y-4">
                    <div>
                      {/* Group Header */}
                      <div className="flex items-start justify-between pb-3 border-b border-gray-100">
                        <div>
                          <div className="flex items-center space-x-2">
                            <h3 className="font-bold text-sm text-gray-900">{group.name}</h3>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-[#84353F] border border-rose-200">
                              {group.selection_type === 'SINGLE' ? 'Single Choice' : `Multiple Choice (Max ${group.max_selections || 'Any'})`}
                            </span>
                            {Boolean(group.is_mandatory) && (
                              <span className="px-1.5 py-0.5 rounded text-[9.5px] font-bold bg-amber-100 text-amber-800">
                                Required
                              </span>
                            )}
                          </div>
                          {group.description && (
                            <p className="text-xs text-gray-500 mt-1">{group.description}</p>
                          )}
                          <div className="mt-1 flex items-center space-x-1 text-[11px] text-gray-500 font-medium">
                            <Tag className="w-3 h-3 text-gray-400" />
                            <span>Linked to <strong>{linkedCount}</strong> menu items</span>
                          </div>
                        </div>

                        <div className="flex items-center space-x-1.5">
                          <button
                            onClick={() => handleOpenEditGroup(group)}
                            className="p-1.5 rounded-lg text-gray-500 hover:text-gray-900 hover:bg-gray-100 transition-colors"
                            title="Edit Customisation Group"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleDeleteGroup(group.id)}
                            className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                            title="Archive Group"
                          >
                            <Archive className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Options Section */}
                      <div className="mt-3">
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                            Available Options ({options.length})
                          </span>
                          <button
                            onClick={() => handleOpenAddOption(group.id)}
                            className="text-xs text-[#84353F] hover:text-[#9C414B] font-bold flex items-center space-x-1 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Add Option</span>
                          </button>
                        </div>

                        <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1 custom-scroll">
                          {options.length === 0 ? (
                            <div className="py-4 text-center text-xs text-gray-400 bg-gray-50 rounded-xl border border-dashed border-gray-200">
                              No options in this group yet. Click "Add Option" above.
                            </div>
                          ) : (
                            options.map(opt => (
                              <div
                                key={opt.id}
                                className="p-2.5 rounded-xl bg-gray-50 border border-gray-200 flex items-center justify-between hover:bg-white transition-colors"
                              >
                                <div className="flex items-center space-x-2">
                                  <span className="font-semibold text-xs text-gray-800">{opt.name}</span>
                                  {Boolean(opt.is_default) && (
                                    <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-emerald-100 text-emerald-800">
                                      Default
                                    </span>
                                  )}
                                </div>

                                <div className="flex items-center space-x-3">
                                  <span className="font-mono font-bold text-xs text-gray-900">
                                    {Number(opt.price) === 0 ? 'Free (₹0)' : `+₹${Number(opt.price).toFixed(2)}`}
                                  </span>
                                  <div className="flex items-center space-x-1">
                                    <button
                                      onClick={() => handleOpenEditOption(group.id, opt)}
                                      className="p-1 rounded text-gray-400 hover:text-gray-700 hover:bg-gray-200 transition-colors"
                                      title="Edit Option Price"
                                    >
                                      <Edit2 className="w-3 h-3" />
                                    </button>
                                    <button
                                      onClick={() => handleDeleteOption(opt.id)}
                                      className="p-1 rounded text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                                      title="Delete Option"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                    </button>
                                  </div>
                                </div>
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* QUICK LINK CUSTOMISATIONS MODAL FOR PRODUCT */}
      {linkingProduct && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-gray-200 rounded-2xl w-full max-w-md p-6 space-y-4 shadow-xl">
            <div className="flex justify-between items-center pb-3 border-b border-gray-100">
              <div>
                <h3 className="font-bold text-base text-gray-900">
                  Customisations for: {linkingProduct.name}
                </h3>
                <p className="text-xs text-gray-500">
                  Select which customisation groups apply to this menu item.
                </p>
              </div>
              <button onClick={() => setLinkingProduct(null)} className="text-gray-400 hover:text-gray-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2 max-h-72 overflow-y-auto p-1 custom-scroll">
              {modifierGroups.length === 0 ? (
                <div className="py-6 text-center text-xs text-gray-400">
                  No customisation groups available. Create one first in the Customisations tab.
                </div>
              ) : (
                modifierGroups.map(g => {
                  const isChecked = quickLinkedGroupIds.includes(g.id);
                  const opts = g.options || [];
                  const samplePreview = opts.map(o => `${o.name}${Number(o.price) > 0 ? ` (+₹${o.price})` : ''}`).slice(0, 3).join(', ');
                  return (
                    <label
                      key={g.id}
                      className={`p-3 rounded-xl border flex items-start space-x-3 cursor-pointer transition-colors ${
                        isChecked ? 'bg-rose-50/50 border-[#84353F]' : 'bg-gray-50 border-gray-200 hover:bg-gray-100'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={e => {
                          if (e.target.checked) setQuickLinkedGroupIds([...quickLinkedGroupIds, g.id]);
                          else setQuickLinkedGroupIds(quickLinkedGroupIds.filter(id => id !== g.id));
                        }}
                        className="mt-0.5 rounded text-[#84353F] focus:ring-[#84353F]"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center space-x-2">
                          <span className="font-bold text-xs text-gray-900">{g.name}</span>
                          <span className="text-[10px] text-gray-500 font-mono">({g.selection_type})</span>
                        </div>
                        {samplePreview && (
                          <p className="text-[10px] text-gray-500 mt-0.5 truncate">
                            {samplePreview}{opts.length > 3 ? '...' : ''}
                          </p>
                        )}
                      </div>
                    </label>
                  );
                })
              )}
            </div>

            <p className="text-[11px] text-gray-500 leading-relaxed">
              Unlinking customisations will remove them from this item's POS dialog without deleting the underlying customisation option.
            </p>

            <div className="flex justify-end space-x-2 pt-3 border-t border-gray-100">
              <button
                onClick={() => setLinkingProduct(null)}
                className="px-4 py-2 text-xs text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg font-medium transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveQuickLinks}
                className="px-5 py-2 bg-[#D9232E] hover:bg-[#B91C26] text-white font-bold text-xs rounded-lg shadow-xs transition-colors cursor-pointer"
              >
                Save Linked Customisations
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CREATE / EDIT CUSTOMISATION GROUP MODAL */}
      {isGroupModalOpen && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-gray-200 rounded-2xl w-full max-w-md p-6 space-y-4 shadow-xl">
            <div className="flex justify-between items-center pb-3 border-b border-gray-100">
              <div>
                <h3 className="font-bold text-base text-gray-900">
                  {editingGroup ? `Edit Group: ${editingGroup.name}` : 'New Customisation Group'}
                </h3>
                <p className="text-xs text-gray-500">e.g. Milk Options, Sweetness Level, Extra Dips</p>
              </div>
              <button onClick={() => setIsGroupModalOpen(false)} className="text-gray-400 hover:text-gray-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            {groupError && (
              <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-xs text-[#D9232E] font-medium">
                {groupError}
              </div>
            )}

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-gray-700 mb-1 font-semibold">Group Title *</label>
                <input
                  type="text"
                  placeholder="e.g. Milk Choices"
                  value={groupName}
                  onChange={e => setGroupName(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-gray-900 focus:outline-none focus:border-[#D9232E]"
                />
              </div>

              <div>
                <label className="block text-gray-700 mb-1 font-semibold">Description</label>
                <input
                  type="text"
                  placeholder="e.g. Choose dairy or plant-based milk"
                  value={groupDescription}
                  onChange={e => setGroupDescription(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-gray-900 focus:outline-none focus:border-[#D9232E]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-gray-700 mb-1 font-semibold">Selection Mode</label>
                  <select
                    value={groupSelectionType}
                    onChange={e => setGroupSelectionType(e.target.value as any)}
                    className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-gray-900 focus:outline-none focus:border-[#D9232E]"
                  >
                    <option value="SINGLE">Single Choice (Radio)</option>
                    <option value="MULTIPLE">Multiple Choice (Checkboxes)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-gray-700 mb-1 font-semibold">Max Choices</label>
                  <input
                    type="number"
                    min="1"
                    value={groupMaxSelections}
                    onChange={e => setGroupMaxSelections(parseInt(e.target.value) || 1)}
                    className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-gray-900 font-mono focus:outline-none focus:border-[#D9232E]"
                  />
                </div>
              </div>

              <div className="p-3 bg-gray-50 border border-gray-200 rounded-xl">
                <label className="flex items-center space-x-2 text-xs font-semibold text-gray-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={groupIsMandatory}
                    onChange={e => setGroupIsMandatory(e.target.checked)}
                    className="rounded text-[#D9232E] focus:ring-[#D9232E]"
                  />
                  <span>Mandatory selection (Customer must select before checkout)</span>
                </label>
              </div>
            </div>

            <div className="flex justify-end space-x-2 pt-3 border-t border-gray-100">
              <button
                onClick={() => setIsGroupModalOpen(false)}
                className="px-4 py-2 text-xs text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg font-medium transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveGroup}
                className="px-5 py-2 bg-[#D9232E] hover:bg-[#B91C26] text-white font-bold text-xs rounded-lg shadow-xs transition-colors cursor-pointer"
              >
                {editingGroup ? 'Save Changes' : 'Create Group'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CREATE / EDIT OPTION MODAL */}
      {isOptionModalOpen && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-gray-200 rounded-2xl w-full max-w-sm p-6 space-y-4 shadow-xl">
            <div className="flex justify-between items-center pb-3 border-b border-gray-100">
              <div>
                <h3 className="font-bold text-base text-gray-900">
                  {editingOption ? `Edit Option: ${editingOption.name}` : 'Add Option to Group'}
                </h3>
                <p className="text-xs text-gray-500">e.g. Almond Milk, Oat Milk, Extra Shot</p>
              </div>
              <button onClick={() => setIsOptionModalOpen(false)} className="text-gray-400 hover:text-gray-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            {optionError && (
              <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-xs text-[#D9232E] font-medium">
                {optionError}
              </div>
            )}

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-gray-700 mb-1 font-semibold">Option Name *</label>
                <input
                  type="text"
                  placeholder="e.g. Almond Milk"
                  value={optionName}
                  onChange={e => setOptionName(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-gray-900 focus:outline-none focus:border-[#D9232E]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-gray-700 mb-1 font-semibold">Add-on Price (₹) *</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={optionPrice}
                    onChange={e => setOptionPrice(parseFloat(e.target.value) || 0)}
                    className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-gray-900 font-mono font-bold focus:outline-none focus:border-[#D9232E]"
                  />
                </div>
                <div>
                  <label className="block text-gray-700 mb-1 font-semibold">Cost Price (₹)</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={optionCostPrice}
                    onChange={e => setOptionCostPrice(parseFloat(e.target.value) || 0)}
                    className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-gray-900 font-mono focus:outline-none focus:border-[#D9232E]"
                  />
                </div>
              </div>

              <div className="p-2.5 bg-gray-50 border border-gray-200 rounded-xl">
                <label className="flex items-center space-x-2 text-xs font-semibold text-gray-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={optionIsDefault}
                    onChange={e => setOptionIsDefault(e.target.checked)}
                    className="rounded text-[#D9232E] focus:ring-[#D9232E]"
                  />
                  <span>Selected by default when adding item</span>
                </label>
              </div>
            </div>

            <div className="flex justify-end space-x-2 pt-3 border-t border-gray-100">
              <button
                onClick={() => setIsOptionModalOpen(false)}
                className="px-4 py-2 text-xs text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg font-medium transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveOption}
                className="px-5 py-2 bg-[#D9232E] hover:bg-[#B91C26] text-white font-bold text-xs rounded-lg shadow-xs transition-colors cursor-pointer"
              >
                {editingOption ? 'Save Option' : 'Add Option'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ADD / EDIT PRODUCT DIALOG */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-gray-200 rounded-xl w-full max-w-lg shadow-2xl p-5 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-gray-200">
              <h3 className="font-bold text-sm text-gray-900">
                {editingProduct ? `Edit ${editingProduct.name}` : 'New Cafe Menu Item'}
              </h3>
              <button onClick={() => setShowAddModal(false)} className="text-gray-400 hover:text-gray-700">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-gray-700 block mb-1">Product Title</label>
                <input
                  type="text"
                  placeholder="e.g. Signature Cold Coffee"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-gray-700 block mb-1">Category</label>
                  <select
                    value={categoryId}
                    onChange={e => setCategoryId(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg"
                  >
                    {categories.map(c => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="font-bold text-gray-700 block mb-1">SKU Code</label>
                  <input
                    type="text"
                    placeholder="e.g. CF-COLD-01"
                    value={sku}
                    onChange={e => setSku(e.target.value)}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg font-mono uppercase"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="font-bold text-gray-700 block mb-1">Selling Price (₹)</label>
                  <input
                    type="number"
                    value={price}
                    onChange={e => setPrice(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="font-bold text-gray-700 block mb-1">Cost Price (₹)</label>
                  <input
                    type="number"
                    value={costPrice}
                    onChange={e => setCostPrice(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="font-bold text-gray-700 block mb-1">GST Rate (%)</label>
                  <input
                    type="number"
                    value={taxRate}
                    onChange={e => setTaxRate(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-gray-700 block mb-1">Preparation KDS Station</label>
                <select
                  value={kitchenStation}
                  onChange={e => setKitchenStation(e.target.value as any)}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg"
                >
                  <option value="KITCHEN">Kitchen Station (Food, Burgers, Fries)</option>
                  <option value="BAR">Coffee Bar (Beverages, Shakes)</option>
                </select>
              </div>

              {/* LINKED CUSTOMIZATION OPTIONS / MODIFIERS SECTION */}
              <div className="pt-3 border-t border-gray-200 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="font-black text-xs uppercase tracking-wider text-gray-900">
                      LINKED CUSTOMIZATION OPTIONS / MODIFIERS
                    </h4>
                    <p className="text-[11px] text-gray-500">
                      Only associated modifiers appear in Cafe POS when this item is ordered.
                    </p>
                  </div>

                  {modifierAddMode === 'NONE' && (
                    <button
                      type="button"
                      onClick={() => setModifierAddMode('CHOOSE')}
                      className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-[#84353F] border border-rose-200 font-bold text-xs flex items-center space-x-1 cursor-pointer transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>+ ADD MODIFIER</span>
                    </button>
                  )}
                </div>

                {/* MODIFIER SELECTION PROMPT / WORKFLOW */}
                {modifierAddMode === 'CHOOSE' && (
                  <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200 space-y-2.5 animate-in fade-in">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-xs text-gray-800">Add Modifier to Menu Item:</span>
                      <button
                        type="button"
                        onClick={() => setModifierAddMode('NONE')}
                        className="text-gray-400 hover:text-gray-700"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const unlinked = modifierGroups.filter(g => !selectedGroupIds.includes(g.id));
                          setSelectedExistingGroupId(unlinked[0]?.id || null);
                          setModifierAddMode('LINK_EXISTING');
                        }}
                        className="p-3 rounded-xl border border-gray-200 bg-white hover:border-[#84353F] hover:bg-rose-50/50 text-left transition-colors cursor-pointer"
                      >
                        <span className="font-bold text-xs text-gray-900 block">Link Existing Modifier</span>
                        <span className="text-[10px] text-gray-500 mt-0.5 block">Select from existing options</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setNewModName('');
                          setNewModType('SINGLE');
                          setNewModMandatory(false);
                          setNewModOptions([{ name: '', price: 0 }]);
                          setNewModError('');
                          setModifierAddMode('CREATE_NEW');
                        }}
                        className="p-3 rounded-xl border border-gray-200 bg-white hover:border-[#84353F] hover:bg-rose-50/50 text-left transition-colors cursor-pointer"
                      >
                        <span className="font-bold text-xs text-gray-900 block">Create New Modifier</span>
                        <span className="text-[10px] text-gray-500 mt-0.5 block">Configure new options &amp; prices</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* WORKFLOW A: LINK EXISTING MODIFIER */}
                {modifierAddMode === 'LINK_EXISTING' && (
                  <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200 space-y-3 animate-in fade-in">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-xs text-gray-800">Select Existing Modifier Group:</span>
                      <button
                        type="button"
                        onClick={() => setModifierAddMode('NONE')}
                        className="text-gray-400 hover:text-gray-700"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    {modifierGroups.filter(g => !selectedGroupIds.includes(g.id)).length === 0 ? (
                      <div className="p-3 text-center text-xs text-gray-400 bg-white rounded-lg border border-dashed border-gray-200">
                        All existing modifier groups are already linked to this item.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <select
                          value={selectedExistingGroupId || ''}
                          onChange={e => setSelectedExistingGroupId(Number(e.target.value))}
                          className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs font-semibold"
                        >
                          {modifierGroups.filter(g => !selectedGroupIds.includes(g.id)).map(g => (
                            <option key={g.id} value={g.id}>
                              {g.name} ({g.selection_type === 'SINGLE' ? 'Single Choice' : 'Multi-choice'}) - {(g.options || []).length} options
                            </option>
                          ))}
                        </select>

                        {selectedExistingGroupId && (
                          <div className="p-2 bg-white rounded-lg border border-gray-200 text-[11px] text-gray-600">
                            <strong>Options preview: </strong>
                            {(modifierGroups.find(g => g.id === selectedExistingGroupId)?.options || []).map(o => `${o.name} (+₹${o.price})`).join(', ') || 'No options'}
                          </div>
                        )}
                      </div>
                    )}

                    <div className="flex justify-end space-x-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setModifierAddMode('NONE')}
                        className="px-3 py-1.5 text-xs text-gray-600 hover:bg-gray-200 rounded-lg font-medium"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleLinkExistingModifier}
                        disabled={!selectedExistingGroupId}
                        className="px-4 py-1.5 rounded-lg bg-[#84353F] hover:bg-[#6e2c34] text-white text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer"
                      >
                        Link to Item
                      </button>
                    </div>
                  </div>
                )}

                {/* WORKFLOW B: CREATE NEW MODIFIER FROM SCRATCH */}
                {modifierAddMode === 'CREATE_NEW' && (
                  <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200 space-y-3 animate-in fade-in">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-xs text-gray-800">Create New Modifier from Scratch:</span>
                      <button
                        type="button"
                        onClick={() => setModifierAddMode('NONE')}
                        className="text-gray-400 hover:text-gray-700"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    {newModError && (
                      <div className="p-2 bg-red-50 border border-red-200 rounded text-[11px] font-bold text-red-700">
                        {newModError}
                      </div>
                    )}

                    <div className="space-y-2">
                      <div>
                        <label className="block text-[11px] font-bold text-gray-700 mb-0.5">Modifier Title *</label>
                        <input
                          type="text"
                          placeholder="e.g. Cheese, Extra Patty, Sweetness"
                          value={newModName}
                          onChange={e => setNewModName(e.target.value)}
                          className="w-full px-2.5 py-1.5 bg-white border border-gray-200 rounded-lg text-xs"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[11px] font-bold text-gray-700 mb-0.5">Selection Mode</label>
                          <select
                            value={newModType}
                            onChange={e => setNewModType(e.target.value as any)}
                            className="w-full px-2.5 py-1.5 bg-white border border-gray-200 rounded-lg text-xs"
                          >
                            <option value="SINGLE">Single Choice (Pick 1)</option>
                            <option value="MULTIPLE">Multiple Choice (Checkboxes)</option>
                          </select>
                        </div>
                        <div className="flex items-center pt-4">
                          <label className="flex items-center space-x-1.5 text-xs text-gray-700 font-semibold cursor-pointer">
                            <input
                              type="checkbox"
                              checked={newModMandatory}
                              onChange={e => setNewModMandatory(e.target.checked)}
                              className="rounded text-[#84353F]"
                            />
                            <span>Required selection</span>
                          </label>
                        </div>
                      </div>

                      {/* Options and prices */}
                      <div>
                        <label className="block text-[11px] font-bold text-gray-700 mb-1">
                          Options &amp; Additional Prices (+₹)
                        </label>
                        <div className="space-y-1.5 max-h-32 overflow-y-auto pr-1 custom-scroll">
                          {newModOptions.map((opt, oIdx) => (
                            <div key={oIdx} className="flex items-center space-x-2">
                              <input
                                type="text"
                                placeholder="Option name (e.g. Truffle Cheddar)"
                                value={opt.name}
                                onChange={e => {
                                  const updated = [...newModOptions];
                                  updated[oIdx].name = e.target.value;
                                  setNewModOptions(updated);
                                }}
                                className="flex-1 px-2.5 py-1 bg-white border border-gray-200 rounded-lg text-xs"
                              />
                              <div className="flex items-center space-x-1 w-24">
                                <span className="text-xs text-gray-500 font-bold">+₹</span>
                                <input
                                  type="number"
                                  min="0"
                                  placeholder="0"
                                  value={opt.price}
                                  onChange={e => {
                                    const updated = [...newModOptions];
                                    updated[oIdx].price = Number(e.target.value) || 0;
                                    setNewModOptions(updated);
                                  }}
                                  className="w-full px-2 py-1 bg-white border border-gray-200 rounded-lg text-xs font-mono font-bold"
                                />
                              </div>
                              {newModOptions.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => setNewModOptions(newModOptions.filter((_, idx) => idx !== oIdx))}
                                  className="text-gray-400 hover:text-red-600 p-1"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                        <button
                          type="button"
                          onClick={() => setNewModOptions([...newModOptions, { name: '', price: 0 }])}
                          className="mt-1.5 text-xs text-[#84353F] hover:text-[#6e2c34] font-bold flex items-center space-x-1 cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Add Another Option</span>
                        </button>
                      </div>
                    </div>

                    <div className="flex justify-end space-x-2 pt-1 border-t border-stone-200">
                      <button
                        type="button"
                        onClick={() => setModifierAddMode('NONE')}
                        className="px-3 py-1.5 text-xs text-gray-600 hover:bg-gray-200 rounded-lg font-medium"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleCreateInlineModifier}
                        className="px-4 py-1.5 rounded-lg bg-[#84353F] hover:bg-[#6e2c34] text-white text-xs font-bold transition-colors cursor-pointer"
                      >
                        Create &amp; Link Modifier
                      </button>
                    </div>
                  </div>
                )}

                {/* CURRENTLY LINKED MODIFIERS LIST */}
                <div className="space-y-2">
                  {selectedGroupIds.length === 0 ? (
                    <div className="p-3.5 rounded-xl bg-gray-50 border border-dashed border-gray-300 text-center">
                      <p className="text-xs text-gray-500 font-semibold">
                        No customisation options linked to this item.
                      </p>
                      <p className="text-[11px] text-gray-400 mt-0.5">
                        In Cafe POS, ordering this item will add directly to cart with zero modifier prompts.
                      </p>
                    </div>
                  ) : (
                    selectedGroupIds.map(gid => {
                      const group = modifierGroups.find(g => g.id === gid);
                      if (!group) return null;
                      const opts = group.options || [];
                      return (
                        <div
                          key={gid}
                          className="p-3 rounded-xl bg-white border border-rose-100 hover:border-rose-200 shadow-2xs flex items-start justify-between transition-colors"
                        >
                          <div className="min-w-0 flex-1 pr-2">
                            <div className="flex items-center space-x-2">
                              <span className="font-bold text-xs text-gray-900">{group.name}</span>
                              <span className="px-1.5 py-0.2 rounded text-[9.5px] font-bold bg-rose-50 text-[#84353F] border border-rose-200">
                                {group.selection_type === 'SINGLE' ? 'Single Choice' : 'Multi-Choice'}
                              </span>
                              {Boolean(group.is_mandatory) && (
                                <span className="px-1.5 py-0.2 rounded text-[9.5px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                                  Required
                                </span>
                              )}
                            </div>
                            <div className="flex flex-wrap gap-1.5 mt-1.5">
                              {opts.map(o => (
                                <span
                                  key={o.id}
                                  className="px-2 py-0.5 rounded-md bg-stone-50 border border-stone-200 text-[10.5px] font-semibold text-stone-700"
                                >
                                  {o.name}{Number(o.price) > 0 ? ` (+₹${o.price})` : ' (₹0)'}
                                </span>
                              ))}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleUnlinkModifier(gid)}
                            className="p-1 rounded-lg text-gray-400 hover:text-red-700 hover:bg-red-50 transition-colors"
                            title="Unlink this modifier from this menu item"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>

            <div className="flex justify-end space-x-2 pt-3 border-t border-gray-200">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="px-3.5 py-1.5 rounded-lg border border-gray-300 text-xs font-semibold text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveProduct}
                className="px-5 py-1.5 rounded-lg bg-[#D9232E] hover:bg-[#B91C26] text-white text-xs font-bold shadow-xs"
              >
                Save Product
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
