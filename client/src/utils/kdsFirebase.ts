/**
 * Firebase Real-time KDS (Kitchen Display System) Service
 * Vinewood POS & Chef Android App Synchronization
 */

import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getFirestore,
  collection,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  getDocs,
  onSnapshot,
  query,
  where,
  orderBy,
  Unsubscribe
} from 'firebase/firestore';
import { getAuth, signInAnonymously } from 'firebase/auth';
import { firebaseConfig, isFirebaseConfigured } from '../firebaseConfig';
import { formatDisplayOrderNumber } from './orderNumber';

export type KDSStatus = 'NOT_SENT' | 'WAITING' | 'PREPARING' | 'READY' | 'SERVED' | 'CANCELLED';

export interface KDSItem {
  id: string; // Deterministic ID: kds_${basketId}_${itemId}
  basketId: number;
  orderNumber: string;
  customerName: string;
  tableOrStation?: string;
  itemId: number;
  itemName: string;
  quantity: number;
  unitPrice?: number;
  modifiers?: Array<{ name: string; price?: number }>;
  notes?: string;
  status: KDSStatus;
  sentToKDSAt: number; // Unix ms
  preparingStartedAt?: number | null; // Unix ms
  readyAt?: number | null; // Unix ms
  prepDurationSeconds?: number | null;
  createdAt: string;
  updatedAt: string;
}

let firebaseAppInstance: any = null;
let firestoreInstance: any = null;
let authInstance: any = null;
let authPromise: Promise<any> | null = null;

export function getKDSFirebase() {
  if (!firestoreInstance) {
    const existingApps = getApps();
    firebaseAppInstance = existingApps.find(a => a.name === 'vinewood-kds') ||
      (existingApps.length > 0 ? existingApps[0] : null);

    if (!firebaseAppInstance && isFirebaseConfigured()) {
      firebaseAppInstance = initializeApp(firebaseConfig, 'vinewood-kds');
    }

    if (firebaseAppInstance) {
      firestoreInstance = getFirestore(firebaseAppInstance);
      authInstance = getAuth(firebaseAppInstance);
    }
  }
  return { app: firebaseAppInstance, db: firestoreInstance, auth: authInstance };
}

export async function ensureKDSAuth() {
  const { auth } = getKDSFirebase();
  if (!auth) return null;
  if (auth.currentUser) return auth.currentUser;

  if (authPromise) return authPromise;

  authPromise = signInAnonymously(auth)
    .then(cred => cred.user)
    .catch(err => {
      console.warn('[KDS FIREBASE] Anonymous auth warning:', err.message);
      return null;
    })
    .finally(() => {
      authPromise = null;
    });

  return authPromise;
}

/**
 * Generates a stable, deterministic ID for any KDS line item
 */
export function getKDSItemId(basketId: number | string, itemId: number | string): string {
  return `kds_${basketId}_${itemId}`;
}

/**
 * Sends an individual café item to KDS via Firebase Firestore with duplicate protection.
 */
export async function sendItemToKDS(params: {
  basketId: number;
  orderNumber?: string;
  customerName?: string;
  tableOrStation?: string;
  itemId: number;
  itemName: string;
  quantity: number;
  unitPrice?: number;
  modifiers?: any[];
  notes?: string;
}): Promise<KDSItem> {
  const { db } = getKDSFirebase();
  await ensureKDSAuth();

  const docId = getKDSItemId(params.basketId, params.itemId);
  const now = Date.now();
  const nowIso = new Date(now).toISOString();

  const orderNum = formatDisplayOrderNumber(params.orderNumber, params.basketId);
  const custName = params.customerName?.trim() || 'Walk-in';

  const kdsRecord: KDSItem = {
    id: docId,
    basketId: params.basketId,
    orderNumber: orderNum,
    customerName: custName,
    tableOrStation: params.tableOrStation || 'Register',
    itemId: params.itemId,
    itemName: params.itemName,
    quantity: params.quantity,
    unitPrice: params.unitPrice || 0,
    modifiers: params.modifiers || [],
    notes: params.notes || '',
    status: 'WAITING',
    sentToKDSAt: now,
    preparingStartedAt: null,
    readyAt: null,
    prepDurationSeconds: null,
    createdAt: nowIso,
    updatedAt: nowIso
  };

  // 1. Update Firestore if online
  if (db) {
    try {
      const docRef = doc(db, 'kds_orders', docId);
      await setDoc(docRef, kdsRecord, { merge: true });
    } catch (err: any) {
      console.error('[KDS FIREBASE] Error writing to Firestore:', err.message);
    }
  }

  // 2. Synchronize local backend SQLite state
  try {
    const token = localStorage.getItem('vw_token') || localStorage.getItem('token');
    await fetch(`/api/kds/orders/${params.itemId}/send`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      }
    });
  } catch (err: any) {
    console.warn('[KDS API] Local backend send warning:', err.message);
  }

  return kdsRecord;
}

/**
 * Updates an item's status in KDS (e.g. WAITING -> PREPARING -> READY -> SERVED)
 */
export async function updateKDSItemStatus(
  docId: string,
  newStatus: KDSStatus,
  currentRecord?: Partial<KDSItem>
): Promise<void> {
  const { db } = getKDSFirebase();
  await ensureKDSAuth();

  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  const updates: Partial<KDSItem> = {
    status: newStatus,
    updatedAt: nowIso
  };

  let prepDurationSeconds: number | null = null;

  if (newStatus === 'PREPARING') {
    updates.preparingStartedAt = now;
  } else if (newStatus === 'READY') {
    updates.readyAt = now;
    const start = currentRecord?.preparingStartedAt;
    if (start) {
      prepDurationSeconds = Math.max(0, Math.round((now - start) / 1000));
      updates.prepDurationSeconds = prepDurationSeconds;
    }
  }

  // 1. Update Firestore
  if (db) {
    try {
      const docRef = doc(db, 'kds_orders', docId);
      await setDoc(docRef, updates, { merge: true });
    } catch (err: any) {
      console.error('[KDS FIREBASE] Error updating Firestore doc:', err.message);
    }
  }

  // 2. Extract item ID and update local backend
  const itemId = currentRecord?.itemId || (docId.startsWith('kds_') ? docId.split('_')[2] : null);
  const basketId = currentRecord?.basketId || (docId.startsWith('kds_') ? Number(docId.split('_')[1]) || undefined : undefined);
  if (itemId) {
    try {
      const token = localStorage.getItem('vw_token') || localStorage.getItem('token');
      await fetch(`/api/kds/orders/${itemId}/status`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          status: newStatus,
          prepDurationSeconds,
          basketId
        })
      });
    } catch (err: any) {
      console.warn('[KDS API] Error syncing status with local backend:', err.message);
    }
  }
}

/**
 * Prunes served or cancelled KDS items older than maxAgeHours (default 24h) to keep Firestore collection minimal
 */
export async function pruneOldKDSOrders(maxAgeHours = 24): Promise<number> {
  const { db } = getKDSFirebase();
  if (!db) return 0;
  try {
    const cutoffMs = Date.now() - maxAgeHours * 60 * 60 * 1000;
    const qOld = query(
      collection(db, 'kds_orders'),
      where('status', 'in', ['SERVED', 'CANCELLED']),
      where('sentToKDSAt', '<', cutoffMs)
    );
    const snap = await getDocs(qOld);
    if (snap.empty) return 0;
    const promises = snap.docs.map(d => deleteDoc(d.ref));
    await Promise.all(promises);
    return snap.size;
  } catch (err: any) {
    // Soft fallback if compound index is still deploying or offline
    console.warn('[KDS CLEANUP] Pruning notice:', err.message);
    return 0;
  }
}

/**
 * Subscribes in real-time to active KDS orders using filtered Firestore onSnapshot.
 * Awaits anonymous authentication BEFORE opening the Firestore watch stream and
 * automatically retries on transient first-launch errors so live sync never stalls.
 */
export function subscribeToKDSOrders(
  onUpdate: (items: KDSItem[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const { db } = getKDSFirebase();

  // If Firebase not configured or offline, return fallback noop
  if (!db) {
    console.warn('[KDS FIREBASE] Firestore not available for real-time subscription.');
    return () => {};
  }

  let cancelled = false;
  let activeUnsub: Unsubscribe | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;

  const q = query(
    collection(db, 'kds_orders'),
    where('status', 'in', ['WAITING', 'PREPARING', 'READY', 'SERVED'])
  );

  const attachListener = async (attempt = 0) => {
    if (cancelled) return;

    // Wait for anonymous auth before attaching snapshot listener (prevents first-launch auth race)
    await ensureKDSAuth().catch(() => null);
    if (cancelled) return;

    if (activeUnsub) {
      try { activeUnsub(); } catch (e) {}
      activeUnsub = null;
    }

    activeUnsub = onSnapshot(
      q,
      (snapshot) => {
        if (cancelled) return;
        const list: KDSItem[] = [];
        snapshot.forEach(docSnap => {
          const data = docSnap.data() as KDSItem;
          list.push({ ...data, id: docSnap.id });
        });
        // Sort in memory: newest first
        list.sort((a, b) => (b.sentToKDSAt || 0) - (a.sentToKDSAt || 0));
        onUpdate(list);
      },
      (err) => {
        if (cancelled) return;
        console.error('[KDS FIREBASE] onSnapshot error:', err.message);
        if (onError) onError(err);

        // Clean up failed listener and schedule exponential-backoff recovery
        if (activeUnsub) {
          try { activeUnsub(); } catch (e) {}
          activeUnsub = null;
        }
        const delayMs = Math.min(15000, 1500 * Math.pow(2, Math.min(attempt, 4)));
        if (retryTimer) clearTimeout(retryTimer);
        retryTimer = setTimeout(() => {
          attachListener(attempt + 1);
        }, delayMs);
      }
    );
  };

  attachListener(0);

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
}

/**
 * Formats elapsed duration from milliseconds to "MM:SS" or "HH:MM:SS"
 */
export function formatDuration(totalSeconds: number): string {
  if (isNaN(totalSeconds) || totalSeconds < 0) return '00:00';
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = Math.floor(totalSeconds % 60);

  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');

  if (hrs > 0) {
    const hh = String(hrs).padStart(2, '0');
    return `${hh}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

/**
 * Calculates live elapsed seconds from a starting timestamp
 */
export function getElapsedSeconds(startMs?: number | null, endMs?: number | null): number {
  if (!startMs) return 0;
  const finish = endMs || Date.now();
  return Math.max(0, Math.floor((finish - startMs) / 1000));
}
