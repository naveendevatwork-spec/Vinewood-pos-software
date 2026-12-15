import React, { createContext, useContext, useState, useEffect, useMemo, useCallback } from 'react';
import {
  KDSItem,
  KDSStatus,
  getKDSItemId,
  subscribeToKDSOrders,
  updateKDSItemStatus,
  sendItemToKDS,
  pruneOldKDSOrders
} from '../utils/kdsFirebase';
import { formatDisplayOrderNumber } from '../utils/orderNumber';

interface KDSContextType {
  items: KDSItem[];
  activeItems: KDSItem[];
  itemMap: Record<string, KDSItem>;
  activeCount: number;
  isConnected: boolean;
  updateStatus: (item: KDSItem, newStatus: KDSStatus) => Promise<void>;
  refreshOrders: () => Promise<void>;
}

const KDSContext = createContext<KDSContextType | undefined>(undefined);

export const KDSProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [items, setItems] = useState<KDSItem[]>([]);
  const [isConnected, setIsConnected] = useState<boolean>(true);

  // Helper to map backend SQLite order to KDSItem structure
  const mapBackendOrderToKDSItem = useCallback((o: any): KDSItem => {
    const basketId = o.bill_id;
    const itemId = o.id;
    const id = getKDSItemId(basketId, itemId);
    const sentTime = o.sent_to_kds_at
      ? new Date(o.sent_to_kds_at).getTime()
      : (o.bill_time ? new Date(o.bill_time).getTime() : Date.now());
    const prepStart = o.preparing_started_at ? new Date(o.preparing_started_at).getTime() : null;
    const readyAt = o.ready_at ? new Date(o.ready_at).getTime() : null;

    return {
      id,
      basketId,
      orderNumber: formatDisplayOrderNumber(o.order_number || o.invoice_number || `VW-${basketId}`),
      customerName: o.customer_name ? o.customer_name.trim() : 'Walk-in',
      tableOrStation: o.table_number ? `Table #${o.table_number}` : 'Counter / Register',
      itemId,
      itemName: o.name,
      quantity: Number(o.quantity) || 1,
      unitPrice: Number(o.unit_price) || 0,
      modifiers: Array.isArray(o.modifiers) ? o.modifiers : [],
      notes: o.notes || '',
      status: (o.kitchen_status || 'NEW') as KDSStatus,
      sentToKDSAt: sentTime,
      preparingStartedAt: prepStart,
      readyAt: readyAt,
      prepDurationSeconds: o.prep_duration_seconds || null,
      createdAt: o.sent_to_kds_at || o.bill_time || new Date().toISOString(),
      updatedAt: o.ready_at || o.preparing_started_at || o.sent_to_kds_at || new Date().toISOString()
    };
  }, []);

  // Fetch local authoritative orders from SQLite backend
  const loadLocalOrders = useCallback(async (): Promise<KDSItem[]> => {
    try {
      const token = localStorage.getItem('vw_token') || localStorage.getItem('token');
      const res = await fetch('/api/kds/orders', {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      const data = await res.json();
      if (data.success && Array.isArray(data.orders)) {
        const localItems = data.orders.map(mapBackendOrderToKDSItem);
        return localItems;
      }
    } catch (err) {
      console.warn('[KDS CONTEXT] Failed to load local orders:', err);
    }
    return [];
  }, [mapBackendOrderToKDSItem]);

  // Initial startup synchronization and real-time subscription lifecycle
  useEffect(() => {
    let isMounted = true;
    let localCache: Record<string, KDSItem> = {};

    // 1. Instant local seeding on launch: no blank screen or waiting for Firebase auth
    loadLocalOrders().then((localList) => {
      if (!isMounted) return;
      if (localList.length > 0) {
        setItems((current) => {
          if (current.length === 0) {
            return localList;
          }
          return current;
        });
        localList.forEach((it) => {
          localCache[it.id] = it;
        });
      }
    });

    // 2. Real-time Firebase Firestore listener
    const unsub = subscribeToKDSOrders(
      async (remoteList) => {
        if (!isMounted) return;
        setIsConnected(true);

        const token = localStorage.getItem('vw_token') || localStorage.getItem('token');
        const remoteMap = new Map<string, KDSItem>();
        remoteList.forEach((it) => remoteMap.set(it.id, it));

        // Sync remote changes (from Chef ADS tablet) with local SQLite backend
        for (const remoteItem of remoteList) {
          const cached = localCache[remoteItem.id];
          // If remote status has changed compared to local SQLite, update local backend
          if (!cached || cached.status !== remoteItem.status) {
            if (remoteItem.itemId && remoteItem.status) {
              try {
                const putRes = await fetch(`/api/kds/orders/${remoteItem.itemId}/status`, {
                  method: 'PUT',
                  headers: {
                    'Content-Type': 'application/json',
                    ...(token ? { Authorization: `Bearer ${token}` } : {})
                  },
                  body: JSON.stringify({
                    status: remoteItem.status,
                    prepDurationSeconds: remoteItem.prepDurationSeconds,
                    basketId: remoteItem.basketId
                  })
                });
                // Cache once persisted or if item does not belong to current local bills (404)
                if (putRes.ok || putRes.status === 404) {
                  localCache[remoteItem.id] = remoteItem;
                }
              } catch {
                // Keep uncached so next snapshot / auth ready retries cleanly
              }
            } else {
              localCache[remoteItem.id] = remoteItem;
            }
          }
        }

        // Check if there are active local orders missing from Firestore (e.g. created while offline)
        const currentLocal = await loadLocalOrders();
        for (const locItem of currentLocal) {
          localCache[locItem.id] = locItem;
          if (
            (locItem.status === 'WAITING' || locItem.status === 'PREPARING') &&
            !remoteMap.has(locItem.id)
          ) {
            // Restore missing active order to Firestore
            sendItemToKDS({
              basketId: locItem.basketId,
              orderNumber: locItem.orderNumber,
              customerName: locItem.customerName,
              tableOrStation: locItem.tableOrStation,
              itemId: locItem.itemId,
              itemName: locItem.itemName,
              quantity: locItem.quantity,
              unitPrice: locItem.unitPrice,
              modifiers: locItem.modifiers,
              notes: locItem.notes
            }).catch(() => {});
          }
        }

        // Merge remote list with any local items
        const mergedMap = new Map<string, KDSItem>();
        // Start with remote list as authoritative for active statuses
        remoteList.forEach((it) => mergedMap.set(it.id, it));
        // Add any local items not present remotely
        currentLocal.forEach((it) => {
          if (!mergedMap.has(it.id)) {
            mergedMap.set(it.id, it);
          }
        });

        const mergedList = Array.from(mergedMap.values());
        mergedList.sort((a, b) => (b.sentToKDSAt || 0) - (a.sentToKDSAt || 0));

        setItems(mergedList);
      },
      (err) => {
        if (!isMounted) return;
        console.warn('[KDS CONTEXT] Remote subscription offline or error:', err);
        setIsConnected(false);
      }
    );

    // 3. Window event listeners: online & focus triggers fast verification
    const handleRecheck = () => {
      loadLocalOrders().then((localList) => {
        if (!isMounted) return;
        if (localList.length > 0) {
          setItems((prev) => {
            const map = new Map<string, KDSItem>();
            prev.forEach((p) => map.set(p.id, p));
            localList.forEach((l) => {
              if (!map.has(l.id)) map.set(l.id, l);
            });
            return Array.from(map.values()).sort(
              (a, b) => (b.sentToKDSAt || 0) - (a.sentToKDSAt || 0)
            );
          });
        }
      });
    };

    window.addEventListener('online', handleRecheck);
    window.addEventListener('focus', handleRecheck);

    // Prune served or cancelled orders older than 24h on mount to maintain minimal quota
    pruneOldKDSOrders(24).catch(() => {});

    return () => {
      isMounted = false;
      unsub();
      window.removeEventListener('online', handleRecheck);
      window.removeEventListener('focus', handleRecheck);
    };
  }, [loadLocalOrders]);

  const activeItems = useMemo(() => {
    return items.filter(
      (it) => it.status === 'WAITING' || it.status === 'PREPARING' || it.status === 'READY'
    );
  }, [items]);

  const activeCount = useMemo(() => {
    return items.filter((it) => it.status === 'WAITING' || it.status === 'PREPARING').length;
  }, [items]);

  const itemMap = useMemo(() => {
    const map: Record<string, KDSItem> = {};
    for (const it of items) {
      map[it.id] = it;
      if (it.itemId) {
        map[`item_${it.itemId}`] = it;
      }
    }
    return map;
  }, [items]);

  const updateStatus = async (item: KDSItem, newStatus: KDSStatus) => {
    // 1. Optimistic local state update
    const now = Date.now();
    setItems((prev) =>
      prev.map((it) => {
        if (it.id === item.id) {
          return {
            ...it,
            status: newStatus,
            preparingStartedAt:
              newStatus === 'PREPARING' ? now : it.preparingStartedAt,
            readyAt: newStatus === 'READY' ? now : it.readyAt,
            updatedAt: new Date(now).toISOString()
          };
        }
        return it;
      })
    );

    // 2. Persist to Firestore and SQLite backend
    await updateKDSItemStatus(item.id, newStatus, item);
  };

  const refreshOrders = async () => {
    const local = await loadLocalOrders();
    if (local.length > 0) {
      setItems((prev) => {
        const map = new Map<string, KDSItem>();
        prev.forEach((p) => map.set(p.id, p));
        local.forEach((l) => map.set(l.id, l));
        return Array.from(map.values()).sort(
          (a, b) => (b.sentToKDSAt || 0) - (a.sentToKDSAt || 0)
        );
      });
    }
  };

  return (
    <KDSContext.Provider
      value={{
        items,
        activeItems,
        itemMap,
        activeCount,
        isConnected,
        updateStatus,
        refreshOrders
      }}
    >
      {children}
    </KDSContext.Provider>
  );
};

export const useKDS = () => {
  const ctx = useContext(KDSContext);
  if (!ctx) {
    return {
      items: [],
      activeItems: [],
      itemMap: {},
      activeCount: 0,
      isConnected: false,
      updateStatus: async () => {},
      refreshOrders: async () => {}
    };
  }
  return ctx;
};
