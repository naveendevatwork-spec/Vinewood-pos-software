import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  collection,
  doc,
  setDoc,
  getDocs,
  onSnapshot,
  query,
  where
} from 'firebase/firestore';
import { signInAnonymously } from 'firebase/auth';
import { StatusBar } from '@capacitor/status-bar';
import { App as CapApp } from '@capacitor/app';
import { LocalNotifications } from '@capacitor/local-notifications';
import {
  Clock,
  Play,
  Check,
  CheckCircle2,
  Hourglass,
  CookingPot,
  Bell,
  UtensilsCrossed,
  Volume2,
  VolumeX,
  Search
} from 'lucide-react';
import { db, auth } from './firebaseConfig';
import { KDSItem, KDSStatus, GroupedOrderTicket } from './types';
import { formatDisplayOrderNumber } from './utils/orderNumber';

// Web Audio API gentle kitchen chime
function playKitchenChime() {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.15); // A5

    gain.gain.setValueAtTime(0.3, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start();
    osc.stop(ctx.currentTime + 0.6);
  } catch (e) {
    // Audio might be blocked before first user gesture
  }
}

export function formatDuration(totalSeconds: number): string {
  if (isNaN(totalSeconds) || totalSeconds < 0) return '00:00';
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = Math.floor(totalSeconds % 60);
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

export function getElapsedSeconds(startMs?: number | null, endMs?: number | null): number {
  if (!startMs) return 0;
  const finish = endMs || Date.now();
  return Math.max(0, Math.floor((finish - startMs) / 1000));
}

type ConnectionStatus = 'connected' | 'connecting' | 'offline';

const App: React.FC = () => {
  const [items, setItems] = useState<KDSItem[]>(() => {
    try {
      const cached = typeof window !== 'undefined' ? localStorage.getItem('vw_kds_cached_orders') : null;
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.filter(
            (it: any) =>
              it &&
              (it.status === 'WAITING' || it.status === 'PREPARING' || it.status === 'READY')
          );
        }
      }
    } catch (e) {}
    return [];
  });
  const [filterTab, setFilterTab] = useState<'ALL' | 'WAITING' | 'PREPARING' | 'READY'>('ALL');
  const [currentTime, setCurrentTime] = useState<number>(Date.now());
  const [updatingDocIds, setUpdatingDocIds] = useState<Set<string>>(new Set());
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    return typeof window !== 'undefined' && localStorage.getItem('vw_kds_sound') !== 'false';
  });
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>(() => {
    if (typeof window !== 'undefined' && !window.navigator.onLine) return 'offline';
    const wasConnected = typeof window !== 'undefined' && localStorage.getItem('vw_kds_was_connected') === 'true';
    return wasConnected ? 'connected' : (auth.currentUser ? 'connected' : 'connecting');
  });
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [highlightedOrderNumber, setHighlightedOrderNumber] = useState<string | null>(null);
  const highlightTimeoutRef = useRef<any>(null);
  const prevItemsCountRef = useRef<number>(0);
  const isForegroundRef = useRef<boolean>(true);
  const notifiedOrdersRef = useRef<Set<string>>(new Set());
  const isInitialSnapshotRef = useRef<boolean>(true);

  // Toggle sound chime
  const toggleSound = () => {
    setSoundEnabled(prev => {
      const next = !prev;
      localStorage.setItem('vw_kds_sound', String(next));
      return next;
    });
  };

  // Selects an order from a push notification click: opens All Orders, clears search, highlights order
  const selectOrderFromNotification = (rawOrderNum: string) => {
    if (!rawOrderNum) return;
    const formatted = formatDisplayOrderNumber(rawOrderNum);
    // Switch to ALL tab so chef sees all active orders
    setFilterTab('ALL');
    // DO NOT set searchQuery to formatted! Keep search empty so all orders remain visible!
    setSearchQuery('');
    // Highlight the target order and bubble to top
    setHighlightedOrderNumber(formatted);

    if (highlightTimeoutRef.current) {
      clearTimeout(highlightTimeoutRef.current);
    }
    highlightTimeoutRef.current = setTimeout(() => {
      setHighlightedOrderNumber(null);
    }, 6000);
  };

  // Listen for App foreground / background transitions and setup notifications
  useEffect(() => {
    const reconcileOrders = async () => {
      if (typeof window !== 'undefined' && !window.navigator.onLine) {
        setConnectionStatus('offline');
        return;
      }
      if (!auth.currentUser) {
        await signInAnonymously(auth).catch(() => {});
      }
      const q = query(
        collection(db, 'kds_orders'),
        where('status', 'in', ['WAITING', 'PREPARING', 'READY'])
      );
      getDocs(q).then(snap => {
        const list: KDSItem[] = [];
        snap.forEach(d => list.push({ ...d.data() as KDSItem, id: d.id }));
        setItems(prev => {
          const map = new Map<string, KDSItem>();
          list.forEach(item => map.set(item.id, item));
          const sorted = Array.from(map.values()).sort((a, b) => (b.sentToKDSAt || 0) - (a.sentToKDSAt || 0));
          try {
            localStorage.setItem('vw_kds_cached_orders', JSON.stringify(sorted));
          } catch (e) {}
          return sorted;
        });
        setConnectionStatus('connected');
        try {
          localStorage.setItem('vw_kds_was_connected', 'true');
        } catch (e) {}
      }).catch(err => {
        console.warn('[KDS Resume Sync] notice:', err);
        if (typeof window !== 'undefined' && !window.navigator.onLine) {
          setConnectionStatus('offline');
        }
      });
    };

    let appStateSub: any = null;
    try {
      appStateSub = CapApp.addListener('appStateChange', ({ isActive }) => {
        isForegroundRef.current = isActive;
        if (isActive) {
          reconcileOrders();
        }
      });
    } catch (e) {}

    const handleVisibilityChange = () => {
      if (document.hidden || document.visibilityState === 'hidden') {
        isForegroundRef.current = false;
      } else {
        isForegroundRef.current = true;
        reconcileOrders();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    const handleOnline = () => {
      setConnectionStatus('connected');
      reconcileOrders();
    };
    const handleOffline = () => {
      setConnectionStatus('offline');
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // Request notification permissions & register Android channel
    try {
      LocalNotifications.requestPermissions()
        .then(() => {
          LocalNotifications.createChannel({
            id: 'kds_new_orders',
            name: 'New Kitchen Orders',
            description: 'Alerts when new food orders are sent to the kitchen',
            importance: 5,
            visibility: 1,
            vibration: true,
            sound: undefined
          }).catch(err => console.warn('[KDS Channel] error:', err));
        })
        .catch(() => {});
    } catch (e) {}

    // Global hook for native Android intent deep-linking
    (window as any).__KDS_SELECT_ORDER = (orderNum: string) => {
      selectOrderFromNotification(orderNum);
    };

    // Notification click listener: jumps to and highlights the order
    let notifClickSub: any = null;
    try {
      notifClickSub = LocalNotifications.addListener('localNotificationActionPerformed', (action) => {
        const orderNum = action.notification.extra?.orderNumber;
        if (orderNum) {
          selectOrderFromNotification(orderNum);
        }
      });
    } catch (e) {}

    return () => {
      if (appStateSub && typeof appStateSub.remove === 'function') appStateSub.remove();
      if (notifClickSub && typeof notifClickSub.remove === 'function') notifClickSub.remove();
      if (highlightTimeoutRef.current) clearTimeout(highlightTimeoutRef.current);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      delete (window as any).__KDS_SELECT_ORDER;
    };
  }, []);

  // Initialize Safe Area Status Bar insets on native platforms
  useEffect(() => {
    try {
      StatusBar.getInfo().then(info => {
        if (info && typeof info.height === 'number' && info.height > 0) {
          document.documentElement.style.setProperty('--safe-area-inset-top', `${info.height}px`);
        }
      }).catch(() => {});
    } catch (e) {}
  }, []);

  // Firebase anonymous authentication & real-time subscription
  useEffect(() => {
    let cancelled = false;
    let activeUnsub: (() => void) | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;

    const q = query(
      collection(db, 'kds_orders'),
      where('status', 'in', ['WAITING', 'PREPARING', 'READY'])
    );

    const startSubscription = async (attempt = 0) => {
      if (cancelled) return;

      if (!auth.currentUser) {
        try {
          await signInAnonymously(auth);
          if (!cancelled && typeof window !== 'undefined' && window.navigator.onLine) {
            setConnectionStatus('connected');
          }
        } catch (err) {
          console.error('Firebase Auth failed:', err);
          if (!cancelled) {
            if (typeof window !== 'undefined' && !window.navigator.onLine) {
              setConnectionStatus('offline');
            } else {
              setConnectionStatus('connecting');
            }
          }
        }
      } else if (typeof window !== 'undefined' && window.navigator.onLine) {
        setConnectionStatus('connected');
      }

      if (cancelled) return;

      if (activeUnsub) {
        try { activeUnsub(); } catch (e) {}
        activeUnsub = null;
      }

      activeUnsub = onSnapshot(
        q,
        { includeMetadataChanges: true },
        (snapshot) => {
          if (cancelled) return;
          setConnectionStatus('connected');
          try {
            localStorage.setItem('vw_kds_was_connected', 'true');
          } catch (e) {}

          const list: KDSItem[] = [];
          snapshot.forEach(docSnap => {
            list.push({ ...docSnap.data() as KDSItem, id: docSnap.id });
          });

          // Persist to local cache immediately
          try {
            localStorage.setItem('vw_kds_cached_orders', JSON.stringify(list));
          } catch (e) {}

          // Check waiting items
          const waitingItems = list.filter(it => it.status === 'WAITING');
          const currentWaitingCount = waitingItems.length;

          // Initial snapshot: populate seed without spamming notifications
          if (isInitialSnapshotRef.current) {
            isInitialSnapshotRef.current = false;
            for (const item of waitingItems) {
              const raw = item.orderNumber || (item.basketId ? `VW${item.basketId}` : 'VW001');
              notifiedOrdersRef.current.add(formatDisplayOrderNumber(raw, item.basketId));
            }
            prevItemsCountRef.current = currentWaitingCount;
            list.sort((a, b) => (b.sentToKDSAt || 0) - (a.sentToKDSAt || 0));
            setItems(list);
            return;
          }

          // Track waiting orders
          for (const item of waitingItems) {
            const rawOrderNum = item.orderNumber || (item.basketId ? `VW${item.basketId}` : 'VW001');
            const formattedNum = formatDisplayOrderNumber(rawOrderNum, item.basketId);
            notifiedOrdersRef.current.add(formattedNum);
          }

          // Determine foreground vs background
          const isAppInBackground = !isForegroundRef.current || (typeof document !== 'undefined' && (document.hidden || document.visibilityState === 'hidden'));

          if (!isAppInBackground) {
            // Foreground: live kitchen chime on new orders OR additional items
            if (currentWaitingCount > prevItemsCountRef.current && prevItemsCountRef.current >= 0) {
              if (soundEnabled) playKitchenChime();
            }
          }
          prevItemsCountRef.current = currentWaitingCount;

          // Sort by newest first
          list.sort((a, b) => (b.sentToKDSAt || 0) - (a.sentToKDSAt || 0));
          setItems(list);
        },
        (err) => {
          if (cancelled) return;
          console.error('Firestore listener error:', err);
          if (typeof window !== 'undefined' && !window.navigator.onLine) {
            setConnectionStatus('offline');
          } else {
            // If we already have cached items, do not unnecessarily flash 'connecting'
            setItems(prev => {
              if (prev.length === 0) setConnectionStatus('connecting');
              return prev;
            });
          }

          if (activeUnsub) {
            try { activeUnsub(); } catch (e) {}
            activeUnsub = null;
          }
          const delayMs = Math.min(15000, 1500 * Math.pow(2, Math.min(attempt, 4)));
          if (retryTimer) clearTimeout(retryTimer);
          retryTimer = setTimeout(() => {
            startSubscription(attempt + 1);
          }, delayMs);
        }
      );
    };

    startSubscription(0);

    return () => {
      cancelled = true;
      if (retryTimer) {
        clearTimeout(retryTimer);
        retryTimer = null;
      }
      if (activeUnsub) {
        try { activeUnsub(); } catch (e) {}
        activeUnsub = null;
      }
    };
  }, [db, auth, soundEnabled]);

  // Live clock tick every second
  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Active items (strictly WAITING, PREPARING, READY — excludes NEW/SERVED/CANCELLED)
  const activeItems = useMemo(() => {
    return items.filter(
      it => it.status === 'WAITING' || it.status === 'PREPARING' || it.status === 'READY'
    );
  }, [items]);

  // Status counts
  const counts = useMemo(() => {
    const waiting = activeItems.filter(it => it.status === 'WAITING').length;
    const preparing = activeItems.filter(it => it.status === 'PREPARING').length;
    const ready = activeItems.filter(it => it.status === 'READY').length;
    return {
      all: activeItems.length,
      waiting,
      preparing,
      ready
    };
  }, [activeItems]);

  // Group items by unique Order/Basket identifier
  const tickets = useMemo<GroupedOrderTicket[]>(() => {
    const map = new Map<string, GroupedOrderTicket>();

    for (const item of activeItems) {
      const rawOrderNum = item.orderNumber || (item.basketId ? `VW${item.basketId}` : 'VW001');
      const formattedOrderNo = formatDisplayOrderNumber(rawOrderNum, item.basketId);
      const orderKey = item.basketId ? `basket_${item.basketId}` : (item.orderNumber ? `order_${item.orderNumber}` : `item_${item.id}`);

      if (!map.has(orderKey)) {
        map.set(orderKey, {
          orderKey,
          orderNumber: formattedOrderNo,
          customerName: item.customerName || 'Walk-in',
          tableOrStation: item.tableOrStation || 'Register Order',
          sentToKDSAt: item.sentToKDSAt || currentTime,
          items: [],
          allWaiting: true,
          allPreparing: true,
          allReady: true,
          hasWaiting: false,
          hasPreparing: false,
          hasReady: false
        });
      }

      const ticket = map.get(orderKey)!;
      ticket.items.push(item);
      if (item.sentToKDSAt && item.sentToKDSAt < ticket.sentToKDSAt) {
        ticket.sentToKDSAt = item.sentToKDSAt;
      }
      if (item.status === 'WAITING') ticket.hasWaiting = true;
      if (item.status === 'PREPARING') ticket.hasPreparing = true;
      if (item.status === 'READY') ticket.hasReady = true;
    }

    const ticketList = Array.from(map.values()).map(t => ({
      ...t,
      allWaiting: t.items.length > 0 && t.items.every(i => i.status === 'WAITING'),
      allPreparing: t.items.length > 0 && t.items.every(i => i.status === 'PREPARING'),
      allReady: t.items.length > 0 && t.items.every(i => i.status === 'READY')
    }));

    // Sort tickets:
    // 1. Highlighted order ALWAYS at the very top
    // 2. Otherwise sort by newest sentToKDSAt first
    ticketList.sort((a, b) => {
      if (highlightedOrderNumber) {
        if (a.orderNumber === highlightedOrderNumber) return -1;
        if (b.orderNumber === highlightedOrderNumber) return 1;
      }
      return (b.sentToKDSAt || 0) - (a.sentToKDSAt || 0);
    });

    // Filter tickets based on selected tab and search
    return ticketList.filter(t => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matches =
          t.orderNumber.toLowerCase().includes(q) ||
          t.customerName.toLowerCase().includes(q) ||
          t.items.some(i => i.itemName.toLowerCase().includes(q));
        if (!matches) return false;
      }

      if (filterTab === 'WAITING') return t.hasWaiting;
      if (filterTab === 'PREPARING') return t.hasPreparing;
      if (filterTab === 'READY') return t.hasReady;
      return true;
    });
  }, [activeItems, filterTab, searchQuery, currentTime, highlightedOrderNumber]);

  // Standard clickable button status update
  const handleUpdateItemStatus = async (item: KDSItem, newStatus: KDSStatus) => {
    if (updatingDocIds.has(item.id)) return;
    setUpdatingDocIds(prev => new Set(prev).add(item.id));
    try {
      if (!auth.currentUser) {
        await signInAnonymously(auth).catch(() => {});
      }
      const docRef = doc(db, 'kds_orders', item.id);
      const now = Date.now();
      const updates: any = {
        status: newStatus,
        updatedAt: new Date(now).toISOString()
      };
      if (newStatus === 'PREPARING') {
        updates.preparingStartedAt = now;
      } else if (newStatus === 'READY') {
        updates.readyAt = now;
        if (item.preparingStartedAt) {
          updates.prepDurationSeconds = Math.max(0, Math.round((now - item.preparingStartedAt) / 1000));
        }
      }
      await setDoc(docRef, updates, { merge: true });
    } catch (err: any) {
      console.error('Error updating status in Firestore:', err);
    } finally {
      setUpdatingDocIds(prev => {
        const next = new Set(prev);
        next.delete(item.id);
        return next;
      });
    }
  };

  // Batch update handler (Accept All)
  const handleBatchUpdateTicket = async (ticket: GroupedOrderTicket, targetStatus: KDSStatus) => {
    const eligibleItems = ticket.items.filter(it => {
      if (targetStatus === 'PREPARING') return it.status === 'WAITING';
      if (targetStatus === 'READY') return it.status === 'PREPARING';
      return false;
    });

    for (const item of eligibleItems) {
      handleUpdateItemStatus(item, targetStatus);
    }
  };

  return (
    <div
      className="h-full w-full bg-[#4A0A12] text-white font-sans flex flex-col overflow-hidden select-none overscroll-none"
      style={{ paddingTop: 'var(--safe-area-inset-top, 0px)' }}
    >
      {/* 1. Header: Stationary & Non-Scrollable (Logo, Live Connection, Search + Sound Row, Filters) */}
      <header className="shrink-0 bg-[#4A0A12] px-4 pt-4 pb-3 z-30 shadow-md select-none">
        {/* Centered Logo & Connection Status */}
        <div className="flex flex-col items-center justify-center text-center px-4">
          <img
            src="/vinewood-logo.png"
            alt="Vinewood"
            className="h-[37px] sm:h-11 md:h-[51px] w-auto max-w-full object-contain mx-auto select-none"
          />
          <div className="flex items-center justify-center space-x-1.5 text-xs text-rose-100 font-semibold mt-1.5">
            <span className={`w-2.5 h-2.5 rounded-full ${
              connectionStatus === 'connected' ? 'bg-emerald-400 animate-pulse' :
              connectionStatus === 'offline' ? 'bg-rose-500' : 'bg-amber-400'
            }`} />
            <span>
              {connectionStatus === 'connected' ? 'Live Connected KDS' :
               connectionStatus === 'offline' ? 'Offline – Reconnecting...' :
               'Connecting to KDS...'}
            </span>
          </div>
        </div>

        {/* Search Bar & Speaker Button Row */}
        <div className="mt-3.5 flex items-center gap-2">
          {/* Flexible Search Bar */}
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search order #, customer name, dish..."
              className="w-full pl-11 pr-4 py-2.5 rounded-full text-xs sm:text-sm bg-white text-slate-900 placeholder-slate-400 shadow-sm focus:outline-none focus:ring-2 focus:ring-rose-300 transition-all font-medium"
            />
          </div>

          {/* Inline Speaker/Sound Button */}
          <button
            type="button"
            onClick={toggleSound}
            className="shrink-0 w-10 h-10 rounded-full border border-white/20 bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-all active:scale-95 cursor-pointer backdrop-blur-xs"
            title={soundEnabled ? 'Chime sound enabled' : 'Chime sound muted'}
            aria-label={soundEnabled ? 'Mute sound' : 'Enable sound'}
          >
            {soundEnabled ? <Volume2 className="w-5 h-5 text-white" /> : <VolumeX className="w-5 h-5 text-white/50" />}
          </button>
        </div>

        {/* 2. Status Filter Tabs */}
        <div className="mt-3 flex items-center space-x-2 overflow-x-auto pb-1 custom-scroll">
          {[
            { id: 'ALL', label: 'All Orders', count: counts.all, icon: UtensilsCrossed },
            { id: 'WAITING', label: 'Waiting', count: counts.waiting, icon: Hourglass },
            { id: 'PREPARING', label: 'Preparing', count: counts.preparing, icon: CookingPot },
            { id: 'READY', label: 'Ready', count: counts.ready, icon: Bell }
          ].map(tab => {
            const isActive = filterTab === tab.id;
            const TabIcon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setFilterTab(tab.id as any)}
                className={`flex items-center space-x-2 px-4 py-2 rounded-full text-xs font-bold transition-all cursor-pointer shrink-0 ${
                  isActive
                    ? 'bg-white text-[#4A0A12] shadow-sm'
                    : 'bg-transparent border border-white/30 text-white/90 hover:bg-white/10'
                }`}
              >
                <TabIcon className={`w-3.5 h-3.5 ${isActive ? 'text-[#4A0A12]' : 'text-white/80'}`} />
                <span>{tab.label}</span>
                <span
                  className={`ml-1 min-w-5 h-5 px-1.5 flex items-center justify-center rounded-full text-[11px] font-black font-mono ${
                    isActive ? 'bg-[#4A0A12] text-white' : 'bg-white/20 text-white'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
      </header>

      {/* 3. Main Content: Independent & Smoothly Scrollable Orders List */}
      <main className="flex-1 min-h-0 p-4 overflow-y-auto overscroll-contain">
        {tickets.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center py-20 text-center">
            <div className="w-16 h-16 rounded-3xl bg-white/10 text-white flex items-center justify-center mb-3">
              <UtensilsCrossed className="w-8 h-8 text-rose-200" />
            </div>
            <h3 className="text-base font-extrabold text-white">
              {filterTab === 'ALL'
                ? 'No active orders in the kitchen'
                : `No orders in ${filterTab.toLowerCase()} status`}
            </h3>
            <p className="text-xs text-rose-200/70 mt-1 max-w-xs">
              Orders sent from Vinewood POS will appear here automatically with real-time updates.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {tickets.map(ticket => {
              const isHighlighted = ticket.orderNumber === highlightedOrderNumber;
              return (
                <div
                  key={ticket.orderKey}
                  ref={isHighlighted ? (el) => {
                    if (el) {
                      setTimeout(() => {
                        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      }, 100);
                    }
                  } : undefined}
                  className={`bg-white rounded-3xl border-2 transition-all duration-300 ${
                    isHighlighted
                      ? 'border-[#7F1D1D] ring-4 ring-[#7F1D1D]/30 shadow-2xl scale-[1.01]'
                      : 'border-[#7F1D1D]/30 shadow-lg'
                  } p-4 sm:p-5 flex flex-col justify-between overflow-hidden text-slate-800`}
                >
                  <div>
                    {/* Ticket Header: Prominent Order Number | Customer Name | Time + Accept All */}
                    <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100">
                      <div className="min-w-0">
                        <div className="flex items-center space-x-2.5 flex-wrap">
                          <span className={`text-base sm:text-lg font-black font-mono px-2.5 py-1 rounded-xl border ${
                            isHighlighted
                              ? 'text-white bg-[#7F1D1D] border-[#7F1D1D]'
                              : 'text-[#7F1D1D] bg-rose-50 border-rose-200'
                          }`}>
                            {formatDisplayOrderNumber(ticket.orderNumber)}
                          </span>
                          {isHighlighted && (
                            <span className="text-[10px] font-black uppercase tracking-wider bg-rose-100 text-[#7F1D1D] px-2 py-0.5 rounded-full border border-rose-200 animate-pulse">
                              Selected Order
                            </span>
                          )}
                          <span className="text-base sm:text-lg font-extrabold text-[#0F172A] truncate max-w-[140px] sm:max-w-[200px]" title={ticket.customerName}>
                            {ticket.customerName}
                          </span>
                        </div>
                        <div className="flex items-center space-x-1.5 text-slate-500 font-mono text-xs font-semibold mt-1">
                          <Clock className="w-3.5 h-3.5 text-slate-400" />
                          <span>{new Date(ticket.sentToKDSAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                        </div>
                      </div>

                      {/* Header Batch Action: Accept All */}
                      {ticket.hasWaiting && (
                        <button
                          type="button"
                          onClick={() => handleBatchUpdateTicket(ticket, 'PREPARING')}
                          className="px-3.5 py-1.5 rounded-xl bg-[#7F1D1D] hover:bg-[#5B1323] text-white font-extrabold text-xs shadow-xs flex items-center space-x-1.5 transition-all active:scale-95 cursor-pointer shrink-0"
                          title="Accept and start preparing all waiting items in this order"
                        >
                          <Play className="w-3 h-3 fill-current" />
                          <span>Accept All</span>
                        </button>
                      )}
                    </div>

                    {/* Ticket Items List */}
                    <div className="pt-3.5 space-y-3.5 divide-y divide-slate-100">
                      {ticket.items.map(item => {
                        const isWaiting = item.status === 'WAITING';
                        const isPreparing = item.status === 'PREPARING';
                        const isReady = item.status === 'READY';
                        const isUpdating = updatingDocIds.has(item.id);

                        const waitSecs = getElapsedSeconds(item.sentToKDSAt, isPreparing || isReady ? (item.preparingStartedAt || currentTime) : currentTime);
                        const prepSecs = item.preparingStartedAt ? getElapsedSeconds(item.preparingStartedAt, isReady ? (item.readyAt || currentTime) : currentTime) : 0;
                        const finalPrepDuration = item.prepDurationSeconds || (item.readyAt && item.preparingStartedAt ? Math.round((item.readyAt - item.preparingStartedAt) / 1000) : null);

                        return (
                          <div key={item.id} className="pt-3.5 first:pt-0 space-y-2.5">
                            <div className="flex items-start justify-between gap-3">
                              {/* Quantity & Item Name */}
                              <div className="flex items-start space-x-2.5 min-w-0 flex-1">
                                <span className="font-mono font-black text-base sm:text-lg text-[#7F1D1D] shrink-0 leading-tight pt-0.5">
                                  {item.quantity}×
                                </span>
                                <div className="min-w-0">
                                  <div className="font-extrabold text-sm sm:text-base text-[#0F172A] leading-snug">
                                    {item.itemName}
                                  </div>

                                  {/* Customizations / Modifiers */}
                                  {item.modifiers && item.modifiers.length > 0 && (
                                    <div className="mt-1 space-y-0.5 text-[11px] text-slate-600 font-medium pl-1.5 border-l-2 border-amber-300">
                                      {item.modifiers.map((m: any, mIdx: number) => (
                                        <div key={mIdx} className="text-[#7F1D1D] font-semibold">+ {m.name}</div>
                                      ))}
                                    </div>
                                  )}

                                  {/* Special Chef Notes */}
                                  {item.notes && (
                                    <div className="mt-1 text-[10.5px] p-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 font-medium">
                                      <span className="font-bold">Note: </span>
                                      {item.notes}
                                    </div>
                                  )}
                                </div>
                              </div>

                              {/* Item Status Badge & Timers */}
                              <div className="shrink-0 flex flex-col items-end leading-none">
                                {isWaiting && (
                                  <div className="flex flex-col items-end">
                                    <span className="px-2 py-0.5 rounded-md text-[9.5px] font-black bg-amber-50 border border-amber-200 text-amber-800 flex items-center gap-1 uppercase">
                                      <Hourglass className="w-2.5 h-2.5 animate-spin-slow text-amber-600" /> WAITING
                                    </span>
                                    <span className="text-[11px] font-mono font-bold text-slate-500 mt-1">
                                      {formatDuration(waitSecs)}
                                    </span>
                                  </div>
                                )}

                                {isPreparing && (
                                  <div className="flex flex-col items-end">
                                    <span className="px-2 py-0.5 rounded-md text-[9.5px] font-black bg-blue-50 border border-blue-200 text-blue-800 flex items-center gap-1 uppercase">
                                      <CookingPot className="w-2.5 h-2.5 text-blue-600" /> PREPARING
                                    </span>
                                    <span className="text-[11px] font-mono font-bold text-slate-500 mt-1">
                                      {formatDuration(prepSecs)}
                                    </span>
                                  </div>
                                )}

                                {isReady && (
                                  <div className="flex flex-col items-end">
                                    <span className="px-2 py-0.5 rounded-md text-[9.5px] font-black bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center gap-1 uppercase">
                                      <Bell className="w-2.5 h-2.5 text-emerald-600" /> READY
                                    </span>
                                    <span className="text-[11px] font-mono font-bold text-emerald-700 mt-1">
                                      {finalPrepDuration ? formatDuration(finalPrepDuration) : 'Done'}
                                    </span>
                                  </div>
                                )}
                              </div>
                            </div>

                            {/* Standard Full-width Clickable Action Button */}
                            <div className="pt-0.5">
                              {isWaiting && (
                                <button
                                  type="button"
                                  disabled={isUpdating}
                                  onClick={() => handleUpdateItemStatus(item, 'PREPARING')}
                                  className="w-full py-2.5 px-3 rounded-xl bg-[#7F1D1D] hover:bg-[#600D18] text-white font-extrabold text-xs sm:text-sm shadow-xs flex items-center justify-center space-x-1.5 transition-all active:scale-98 disabled:opacity-50 cursor-pointer"
                                >
                                  <Play className="w-3.5 h-3.5 fill-current" />
                                  <span>Start Preparing</span>
                                </button>
                              )}

                              {isPreparing && (
                                <button
                                  type="button"
                                  disabled={isUpdating}
                                  onClick={() => handleUpdateItemStatus(item, 'READY')}
                                  className="w-full py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs sm:text-sm shadow-xs flex items-center justify-center space-x-1.5 transition-all active:scale-98 disabled:opacity-50 cursor-pointer"
                                >
                                  <Check className="w-4 h-4 stroke-[2.5]" />
                                  <span>Mark Ready</span>
                                </button>
                              )}

                              {isReady && (
                                <button
                                  type="button"
                                  disabled={isUpdating}
                                  onClick={() => handleUpdateItemStatus(item, 'SERVED')}
                                  className="w-full py-2.5 px-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-extrabold text-xs sm:text-sm shadow-xs flex items-center justify-center space-x-1.5 transition-all active:scale-98 disabled:opacity-50 cursor-pointer"
                                >
                                  <CheckCircle2 className="w-4 h-4" />
                                  <span>Mark Served</span>
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
};

export default App;
