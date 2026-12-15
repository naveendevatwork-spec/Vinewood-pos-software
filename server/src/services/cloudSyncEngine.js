/**
 * VINEWOOD POS - Cloud Sync Engine (Zero-Waste Cloud Sync & Backup)
 * 
 * Architecture Principles:
 * 1. Single Live POS Source of Truth:
 *    - Exactly ONE live POS laptop on the counter running local SQLite.
 *    - Zero multi-laptop sync overhead, zero laptop-to-laptop conflict resolution.
 * 2. Spark Free Tier Strict Observance:
 *    - Normal day idle reads: ZERO.
 *    - Push via coalesced outbox: ~5-9 writes per checkout (< 2,000 writes/day at 200 checkouts/day).
 *    - No 10-minute polling loop! No window-focus polling!
 * 3. Document Model:
 *    - Master & Config (Category A): 1 doc per record in `<collection>/<id>`.
 *    - Live-State (Category B/D: customers, customer_memberships, loyalty_accounts, inventory): 1 doc per record.
 *    - Daily Business (Category B/C: bills, sessions, day summary, businessDay, dayClosing): consolidated in days/{YYYY-MM-DD}.
 *    - Daily Logs (audit, stock tx, loyalty tx, membership ledgers/adjustments, expenses): day_logs/{date}_{type}.
 *    - 800 KB Document Size Guard with automatic rollover to part documents (_p2).
 *    - Checkpoint metadata (sync_meta/state): Atomic checkpoint written in the SAME writeBatch as outbox mutations.
 *    - Checkpoint counts: Counts ONLY non-deleted / non-archived local records.
 * 4. Reinstall & Restoration:
 *    - Clean reinstall restores config, live-state, and last 30 business days (older on demand).
 *    - Automatically resets sqlite_sequence for ALL tables above highest restored ID.
 *    - Advances next invoice sequence safely above restored bills.
 */

const { doc, setDoc, getDoc, collection, getDocs, query, where, limit, writeBatch } = require('firebase/firestore/lite');
const db = require('../db/database');
const { getFirebaseFirestore, ensureAuthenticated, getAuthState } = require('./firebaseAuth');
const os = require('os');
const crypto = require('crypto');

// In-memory sync control flags
let debouncedPushTimer = null;
let isFlushingOutbox = false;
let quotaExceededBackoffUntil = 0;

// Maximum payload size for a single Firestore document before rolling over to a part document (800 KB safe limit)
const MAX_DOC_BYTES = 800 * 1024;

// Telemetry tracker for Firestore operations
const metricsTracker = {
  startedAt: new Date().toISOString(),
  reads: {
    total: 0,
    checkpoint: 0,
    restore: 0,
    onDemand: 0,
    other: 0
  },
  writes: {
    total: 0,
    outboxPush: 0,
    checkpoint: 0,
    backfill: 0,
    dailySummary: 0
  },
  quotaErrors: 0,
  backoffCount: 0
};

function recordMetric(type, category, count = 1) {
  if (type === 'read') {
    metricsTracker.reads.total += count;
    metricsTracker.reads[category] = (metricsTracker.reads[category] || 0) + count;
  } else if (type === 'write') {
    metricsTracker.writes.total += count;
    metricsTracker.writes[category] = (metricsTracker.writes[category] || 0) + count;
  }
}

function getQuotaMetrics() {
  const isBackoff = Boolean(quotaExceededBackoffUntil && Date.now() < quotaExceededBackoffUntil);
  return {
    ...metricsTracker,
    isCircuitBreakerActive: isBackoff,
    backoffUntil: quotaExceededBackoffUntil ? new Date(quotaExceededBackoffUntil).toISOString() : null,
    sparkLimits: {
      dailyReadsLimit: 50000,
      dailyWritesLimit: 20000,
      dailyDeletesLimit: 20000
    },
    usagePercentages: {
      reads: Number(((metricsTracker.reads.total / 50000) * 100).toFixed(2)),
      writes: Number(((metricsTracker.writes.total / 20000) * 100).toFixed(2))
    }
  };
}

// =============================================================================
// METADATA & INSTALL IDENTITY
// =============================================================================

function recordSyncCheckpoint(key, value) {
  try {
    db.run(
      'INSERT INTO cloud_sync_metadata (key, value, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP',
      [key, String(value)]
    );
  } catch (e) {}
}

function getSyncMetadata(key) {
  try {
    const row = db.get('SELECT value FROM cloud_sync_metadata WHERE key = ?', [key]);
    return row ? row.value : null;
  } catch (e) {
    return null;
  }
}

/**
 * Returns a persistent installation ID unique to this machine/installation.
 */
function getInstallId() {
  let id = getSyncMetadata('install_id');
  if (!id) {
    id = 'inst-' + crypto.randomBytes(6).toString('hex');
    recordSyncCheckpoint('install_id', id);
  }
  return id;
}

// Backward compatibility helpers
function getLocalDeviceId() { return getInstallId(); }
function getLocalDeviceName() { return os.hostname() || 'Shop POS'; }
function getLocalDeviceCode() { return 'VW'; }

/**
 * Gets the next monotonic sequence number for outbox mutations.
 */
function getNextOutboxSeq() {
  const metaSeq = Number(getSyncMetadata('last_outbox_seq') || 0);
  const outboxRow = db.get('SELECT MAX(seq) as maxSeq FROM offline_sync_outbox');
  const maxTableSeq = outboxRow && outboxRow.maxSeq ? Number(outboxRow.maxSeq) : 0;
  const nextSeq = Math.max(metaSeq, maxTableSeq) + 1;
  recordSyncCheckpoint('last_outbox_seq', nextSeq);
  return nextSeq;
}

// =============================================================================
// ENTITY COUNTS FOR CHECKPOINT (Non-deleted / Non-archived ONLY)
// =============================================================================

/**
 * Calculates current counts of non-deleted, non-archived business entities in SQLite.
 */
function getNonDeletedEntityCounts() {
  function countSafe(sql, params = []) {
    try {
      const r = db.get(sql, params);
      return r ? Number(r.c || 0) : 0;
    } catch (e) {
      return 0;
    }
  }

  return {
    services: countSafe('SELECT COUNT(*) as c FROM services WHERE is_archived = 0 AND is_active = 1'),
    stations: countSafe('SELECT COUNT(*) as c FROM stations WHERE is_archived = 0'),
    products: countSafe('SELECT COUNT(*) as c FROM products WHERE is_archived = 0'),
    cafe_categories: countSafe('SELECT COUNT(*) as c FROM cafe_categories WHERE is_archived = 0'),
    memberships: countSafe('SELECT COUNT(*) as c FROM memberships WHERE is_archived = 0'),
    customers: countSafe('SELECT COUNT(*) as c FROM customers WHERE is_archived = 0 AND is_deleted = 0'),
    bills: countSafe('SELECT COUNT(*) as c FROM bills WHERE status IN ("PAID", "REFUNDED", "PARTIALLY_REFUNDED", "VOID")'),
    sessions: countSafe('SELECT COUNT(*) as c FROM entertainment_sessions WHERE status = "COMPLETED"'),
    inventory: countSafe('SELECT COUNT(*) as c FROM inventory'),
    timestamp: new Date().toISOString()
  };
}

// =============================================================================
// OUTBOX QUEUE (Coalescing & Debouncing)
// =============================================================================

/**
 * Enqueues an entity mutation for cloud backup.
 * Coalesces duplicate updates for the same entity if still PENDING in outbox.
 */
function enqueueOutbox(entityType, entityId, operation = 'UPSERT', payload = null) {
  try {
    const safeType = String(entityType).toUpperCase();
    const safeId = String(entityId);

    const payloadObj = payload || generatePayload(safeType, safeId);
    if (!payloadObj && operation !== 'DELETE') {
      return;
    }

    const payloadStr = payloadObj ? JSON.stringify(payloadObj) : null;
    const nextSeq = getNextOutboxSeq();

    const existing = db.get(
      'SELECT id FROM offline_sync_outbox WHERE entity_type = ? AND entity_id = ? AND status = "PENDING"',
      [safeType, safeId]
    );

    if (existing) {
      db.run(`
        UPDATE offline_sync_outbox
        SET seq = ?, operation = ?, payload_json = COALESCE(?, payload_json), attempts = 0, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `, [nextSeq, operation, payloadStr, existing.id]);
    } else {
      db.run(`
        INSERT INTO offline_sync_outbox (seq, entity_type, entity_id, operation, payload_json, status, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, 'PENDING', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
      `, [nextSeq, safeType, safeId, operation, payloadStr]);
    }

    db.forceSave();

    // Debounce push: rapid checkout push within 1.5s; other updates 3.5s
    const delayMs = (safeType === 'BILL' || safeType === 'SESSION') ? 1500 : 3500;
    scheduleDebouncedPush(delayMs);
  } catch (err) {
    console.error(`[SYNC OUTBOX] Error enqueuing ${entityType} #${entityId}:`, err.message);
  }
}

function scheduleDebouncedPush(delayMs = 2500) {
  if (debouncedPushTimer) clearTimeout(debouncedPushTimer);
  debouncedPushTimer = setTimeout(() => {
    debouncedPushTimer = null;
    flushOutbox().catch(err => {
      console.warn('[SYNC PUSH] Notice during debounced flush:', err.message);
    });
  }, delayMs);
}

// =============================================================================
// PAYLOAD GENERATION
// =============================================================================

function parseJsonSafe(str, fallback = null) {
  if (!str) return fallback;
  if (typeof str === 'object') return str;
  try { return JSON.parse(str); } catch (e) { return fallback; }
}

function generatePayload(entityType, entityId) {
  try {
    switch (entityType) {
      case 'STATION': {
        const s = db.get('SELECT * FROM stations WHERE id = ?', [entityId]);
        if (!s) return null;
        return {
          id: s.id,
          service_id: s.service_id,
          code: s.code || '',
          name: s.name,
          status: s.status || 'AVAILABLE',
          location_area: s.location_area || '',
          maintenance_status: s.maintenance_status || 'OPERATIONAL',
          display_order: Number(s.display_order || 0),
          is_active: s.is_active !== 0,
          is_archived: s.is_archived === 1,
          updated_at: s.updated_at || new Date().toISOString()
        };
      }

      case 'SERVICE': {
        const s = db.get('SELECT * FROM services WHERE id = ?', [entityId]);
        if (!s) return null;
        return {
          id: s.id,
          name: s.name,
          short_name: s.short_name || s.name,
          category: s.category || 'GAMING',
          description: s.description || '',
          icon: s.icon || 'Gamepad2',
          color: s.color || '#38bdf8',
          billing_model: s.billing_model || 'HOURLY',
          base_price: Number(s.base_price || 0),
          base_duration_mins: Number(s.base_duration_mins || 60),
          billing_increment_mins: Number(s.billing_increment_mins || 15),
          min_charge: Number(s.min_charge || 0),
          min_duration_mins: Number(s.min_duration_mins || 15),
          max_duration_mins: Number(s.max_duration_mins || 480),
          grace_period_mins: Number(s.grace_period_mins || 0),
          rounding_method: s.rounding_method || 'EXACT',
          pricing_mode: s.pricing_mode || 'HOURLY',
          display_order: Number(s.display_order || 0),
          is_active: s.is_active !== 0,
          is_archived: s.is_archived === 1,
          updated_at: s.updated_at || new Date().toISOString()
        };
      }

      case 'PRODUCT': {
        const p = db.get('SELECT * FROM products WHERE id = ?', [entityId]);
        if (!p) return null;
        const inv = db.get('SELECT current_stock FROM inventory WHERE product_id = ?', [entityId]);
        return {
          id: p.id,
          category_id: p.category_id,
          name: p.name,
          sku: p.sku || '',
          description: p.description || '',
          price: Number(p.price || 0),
          cost_price: Number(p.cost_price || 0),
          tax_rate: Number(p.tax_rate || 0),
          gst_rate: Number(p.gst_rate || 0),
          unit: p.unit || 'item',
          prep_time_mins: Number(p.prep_time_mins || 0),
          current_stock: Number(inv?.current_stock || 0),
          is_available: p.is_available !== 0,
          is_archived: p.is_archived === 1,
          updated_at: p.updated_at || new Date().toISOString()
        };
      }

      case 'CATEGORY': {
        const c = db.get('SELECT * FROM cafe_categories WHERE id = ?', [entityId]);
        if (!c) return null;
        return {
          id: c.id,
          name: c.name,
          description: c.description || '',
          icon: c.icon || 'Coffee',
          display_order: Number(c.display_order || 0),
          kitchen_station: c.kitchen_station || 'CAFE',
          is_active: c.is_active !== 0,
          is_archived: c.is_archived === 1,
          created_at: c.created_at || new Date().toISOString()
        };
      }

      case 'MEMBERSHIP': {
        const m = db.get('SELECT * FROM memberships WHERE id = ?', [entityId]);
        if (!m) return null;
        return {
          id: m.id,
          name: m.name,
          code: m.code,
          description: m.description || '',
          price: Number(m.price || 0),
          duration_days: Number(m.duration_days || 0),
          discount_percentage: Number(m.discount_percentage || 0),
          cafe_discount_percentage: Number(m.cafe_discount_percentage || 0),
          loyalty_multiplier: Number(m.loyalty_multiplier || 1),
          bonus_points: Number(m.bonus_points || 0),
          included_hours: Number(m.included_hours || 0),
          included_minutes: Number(m.included_minutes || 0),
          wallet_amount: Number(m.wallet_amount || 0),
          special_conditions: m.special_conditions || '',
          is_active: m.is_active !== 0,
          is_archived: m.is_archived === 1,
          is_deleted: m.is_deleted === 1,
          updated_at: m.updated_at || new Date().toISOString()
        };
      }

      case 'CUSTOMER': {
        const c = db.get('SELECT * FROM customers WHERE id = ?', [entityId]);
        if (!c) return null;
        const loyalty = db.get('SELECT points_balance, lifetime_points_earned, lifetime_points_redeemed FROM loyalty_accounts WHERE customer_id = ?', [entityId]);
        return {
          id: c.id,
          name: c.name,
          phone: c.phone || '',
          email: c.email || '',
          address: c.address || '',
          date_of_birth: c.date_of_birth || null,
          notes: c.notes || '',
          wallet_balance: Number(c.wallet_balance || 0),
          total_visits: Number(c.total_visits || 0),
          lifetime_spend: Number(c.lifetime_spend || 0),
          total_playtime_mins: Number(c.total_playtime_mins || 0),
          gender: c.gender || '',
          loyalty_points: Number(loyalty?.points_balance || 0),
          lifetime_points_earned: Number(loyalty?.lifetime_points_earned || 0),
          lifetime_points_redeemed: Number(loyalty?.lifetime_points_redeemed || 0),
          is_archived: c.is_archived === 1,
          is_deleted: c.is_deleted === 1,
          created_at: c.created_at || new Date().toISOString(),
          updated_at: c.updated_at || new Date().toISOString()
        };
      }

      case 'CUSTOMER_MEMBERSHIP': {
        const cm = db.get('SELECT * FROM customer_memberships WHERE id = ?', [entityId]);
        if (!cm) return null;
        return {
          id: cm.id,
          customer_id: cm.customer_id,
          membership_id: cm.membership_id,
          status: cm.status || 'ACTIVE',
          start_date: cm.start_date,
          expiry_date: cm.expiry_date,
          end_date: cm.expiry_date,
          price_paid: Number(cm.price_paid || 0),
          notes: cm.notes || '',
          remaining_hours: Number(cm.remaining_hours || 0),
          remaining_minutes: Number(cm.remaining_minutes || 0),
          payment_method: cm.payment_method || 'UPI',
          payment_status: cm.payment_status || 'PAID',
          is_archived: cm.is_archived === 1,
          created_at: cm.created_at || new Date().toISOString()
        };
      }

      case 'LOYALTY_ACCOUNT': {
        const la = db.get('SELECT * FROM loyalty_accounts WHERE customer_id = ?', [entityId]);
        if (!la) return null;
        return {
          customer_id: la.customer_id,
          points_balance: Number(la.points_balance || 0),
          lifetime_points_earned: Number(la.lifetime_points_earned || 0),
          lifetime_points_redeemed: Number(la.lifetime_points_redeemed || 0),
          updated_at: la.updated_at || new Date().toISOString()
        };
      }

      case 'INVENTORY': {
        const inv = db.get('SELECT * FROM inventory WHERE product_id = ?', [entityId]);
        if (!inv) return null;
        return {
          product_id: inv.product_id,
          current_stock: Number(inv.current_stock || 0),
          opening_stock: Number(inv.opening_stock || 0),
          low_stock_threshold: Number(inv.low_stock_threshold || 5),
          ideal_stock: Number(inv.ideal_stock || 20),
          unit: inv.unit || 'item',
          updated_at: inv.updated_at || new Date().toISOString()
        };
      }

      case 'BILL': {
        const bill = db.get('SELECT * FROM bills WHERE id = ?', [entityId]);
        if (!bill) return null;
        if (bill.status !== 'PAID' && bill.status !== 'REFUNDED' && bill.status !== 'PARTIALLY_REFUNDED' && bill.status !== 'VOID') {
          return null; // Baskets remain 100% local until checkout settlement
        }

        let custName = 'Walk-in Customer';
        let custPhone = '';
        if (bill.customer_id) {
          const cust = db.get('SELECT name, phone FROM customers WHERE id = ?', [bill.customer_id]);
          if (cust) {
            custName = cust.name;
            custPhone = cust.phone || '';
          }
        }

        const items = db.all('SELECT * FROM bill_items WHERE bill_id = ? ORDER BY id ASC', [entityId]);
        const payments = db.all('SELECT * FROM payments WHERE bill_id = ? ORDER BY id ASC', [entityId]);
        const refunds = db.all('SELECT * FROM refunds WHERE bill_id = ? ORDER BY id ASC', [entityId]);

        // Determine business date (YYYY-MM-DD)
        let businessDate = bill.created_at ? bill.created_at.substring(0, 10) : new Date().toISOString().substring(0, 10);
        if (bill.business_day_id) {
          const bday = db.get('SELECT business_date FROM business_days WHERE id = ?', [bill.business_day_id]);
          if (bday && bday.business_date) businessDate = bday.business_date;
        }

        return {
          id: bill.id,
          businessDate,
          invoice_number: bill.invoice_number || '',
          order_number: bill.order_number || '',
          customer_id: bill.customer_id || null,
          customer_name: custName,
          customer_phone: custPhone,
          table_id: bill.table_id || null,
          bill_type: bill.bill_type || 'ENTERTAINMENT',
          status: bill.status || 'PAID',
          subtotal: Number(bill.subtotal || 0),
          discount_total: Number(bill.discount_total || 0),
          discount_breakdown_json: parseJsonSafe(bill.discount_breakdown_json, {}),
          taxable_amount: Number(bill.taxable_amount || 0),
          cgst_amount: Number(bill.cgst_amount || 0),
          sgst_amount: Number(bill.sgst_amount || 0),
          igst_amount: Number(bill.igst_amount || 0),
          round_off: Number(bill.round_off || 0),
          grand_total: Number(bill.grand_total || 0),
          paid_amount: Number(bill.paid_amount || 0),
          additional_charges_total: Number(bill.additional_charges_total || 0),
          gst_enabled: bill.gst_enabled === 1,
          notes: bill.notes || '',
          cashier_id: bill.cashier_id || null,
          void_reason: bill.void_reason || null,
          voided_at: bill.voided_at || null,
          created_at: bill.created_at || new Date().toISOString(),
          updated_at: bill.updated_at || new Date().toISOString(),
          items: items.map(item => ({
            id: item.id,
            item_type: item.item_type,
            reference_id: item.reference_id,
            name: item.name,
            variant_name: item.variant_name || '',
            quantity: Number(item.quantity || 1),
            unit_price: Number(item.unit_price || 0),
            discount_amount: Number(item.discount_amount || 0),
            taxable_amount: Number(item.taxable_amount || 0),
            tax_rate: Number(item.tax_rate || 0),
            cgst_amount: Number(item.cgst_amount || 0),
            sgst_amount: Number(item.sgst_amount || 0),
            total_amount: Number(item.total_amount || 0),
            modifiers_json: parseJsonSafe(item.modifiers_json, []),
            addons_json: parseJsonSafe(item.addons_json, []),
            session_duration_mins: item.session_duration_mins || 0,
            kitchen_status: item.kitchen_status || 'PENDING'
          })),
          payments: payments.map(pay => ({
            id: pay.id,
            payment_method: pay.payment_method,
            amount: Number(pay.amount || 0),
            received_amount: Number(pay.received_amount || 0),
            change_amount: Number(pay.change_amount || 0),
            transaction_reference: pay.transaction_reference || '',
            notes: pay.notes || '',
            created_at: pay.created_at
          })),
          refunds: refunds.map(ref => ({
            id: ref.id,
            amount: Number(ref.amount || 0),
            reason: ref.reason || '',
            created_at: ref.created_at
          }))
        };
      }

      case 'SESSION': {
        const s = db.get('SELECT * FROM entertainment_sessions WHERE id = ?', [entityId]);
        if (!s) return null;
        let businessDate = s.created_at ? s.created_at.substring(0, 10) : new Date().toISOString().substring(0, 10);
        return {
          id: s.id,
          businessDate,
          station_id: s.station_id,
          service_id: s.service_id,
          customer_id: s.customer_id,
          bill_id: s.bill_id,
          start_time: s.start_time,
          end_time: s.end_time,
          pause_total_seconds: s.pause_total_seconds || 0,
          base_charge: Number(s.base_charge || 0),
          addons_charge: Number(s.addons_charge || 0),
          discount_amount: Number(s.discount_amount || 0),
          final_amount: Number(s.final_amount || 0),
          min_charge: Number(s.min_charge || 0),
          min_charge_applied: s.min_charge_applied === 1,
          status: s.status,
          notes: s.notes || '',
          created_at: s.created_at || new Date().toISOString(),
          updated_at: s.updated_at || new Date().toISOString()
        };
      }

      case 'BUSINESS_DAY': {
        const bd = db.get('SELECT * FROM business_days WHERE id = ?', [entityId]);
        if (!bd) return null;
        return {
          id: bd.id,
          business_date: bd.business_date,
          status: bd.status,
          opened_at: bd.opened_at,
          closed_at: bd.closed_at,
          opened_by: bd.opened_by,
          closed_by: bd.closed_by,
          opening_cash: Number(bd.opening_cash || 0),
          expected_cash: Number(bd.expected_cash || 0),
          closing_cash: Number(bd.closing_cash || 0),
          cash_difference: Number(bd.cash_difference || 0),
          notes: bd.notes || ''
        };
      }

      case 'DAY_CLOSING': {
        const dc = db.get('SELECT * FROM day_closings WHERE id = ?', [entityId]);
        if (!dc) return null;
        return {
          id: dc.id,
          business_day_id: dc.business_day_id,
          business_date: dc.business_date,
          closed_at: dc.closed_at,
          closed_by: dc.closed_by,
          total_revenue: Number(dc.total_revenue || 0),
          cash_revenue: Number(dc.cash_revenue || 0),
          upi_revenue: Number(dc.upi_revenue || 0),
          card_revenue: Number(dc.card_revenue || 0),
          total_bills: Number(dc.total_bills || 0),
          total_gaming_sessions: Number(dc.total_gaming_sessions || 0),
          summary_json: parseJsonSafe(dc.summary_json, {})
        };
      }

      case 'EXPENSE': {
        const exp = db.get('SELECT * FROM expenses WHERE id = ?', [entityId]);
        if (!exp) return null;
        const bdate = exp.expense_date || (exp.created_at ? exp.created_at.substring(0, 10) : new Date().toISOString().substring(0, 10));
        return {
          id: exp.id,
          businessDate: bdate,
          category_id: exp.category_id,
          amount: Number(exp.amount || 0),
          description: exp.description || '',
          payment_method: exp.payment_method || 'CASH',
          expense_date: exp.expense_date,
          created_at: exp.created_at || new Date().toISOString()
        };
      }

      case 'AUDIT_LOG': {
        const a = db.get('SELECT * FROM audit_logs WHERE id = ?', [entityId]);
        if (!a) return null;
        const bdate = a.created_at ? a.created_at.substring(0, 10) : new Date().toISOString().substring(0, 10);
        return {
          id: a.id,
          businessDate: bdate,
          user_id: a.user_id,
          action: a.action,
          entity_type: a.entity_type,
          entity_id: a.entity_id,
          details_json: parseJsonSafe(a.details_json, {}),
          created_at: a.created_at
        };
      }

      case 'SETTINGS': {
        const rows = db.all('SELECT key, value FROM settings');
        const map = {};
        rows.forEach(r => { map[r.key] = r.value; });
        const gst = db.get('SELECT * FROM gst_settings WHERE is_active = 1 LIMIT 1');
        return {
          id: 'app_settings',
          settings: map,
          gst_settings: gst || null,
          updated_at: new Date().toISOString()
        };
      }

      default:
        return null;
    }
  } catch (err) {
    console.error(`[SYNC ENGINE] Error generating payload for ${entityType} #${entityId}:`, err.message);
    return null;
  }
}

/**
 * Calculates a consolidated day summary for the given business date.
 */
function calculateDaySummary(businessDate) {
  try {
    const summary = {
      businessDate,
      totalBills: 0,
      totalRevenue: 0,
      cashRevenue: 0,
      upiRevenue: 0,
      cardRevenue: 0,
      gamingRevenue: 0,
      cafeRevenue: 0,
      gamingSessionsCount: 0,
      updatedAt: new Date().toISOString()
    };

    const billRows = db.all(
      'SELECT id, grand_total, bill_type, status FROM bills WHERE status IN ("PAID", "REFUNDED", "PARTIALLY_REFUNDED") AND date(created_at) = ?',
      [businessDate]
    );

    summary.totalBills = billRows.length;
    for (const b of billRows) {
      summary.totalRevenue += Number(b.grand_total || 0);
      if (b.bill_type === 'ENTERTAINMENT') summary.gamingRevenue += Number(b.grand_total || 0);
      else if (b.bill_type === 'CAFE') summary.cafeRevenue += Number(b.grand_total || 0);
    }

    const payRows = db.all(
      'SELECT p.payment_method, p.amount FROM payments p JOIN bills b ON p.bill_id = b.id WHERE b.status IN ("PAID", "REFUNDED", "PARTIALLY_REFUNDED") AND date(b.created_at) = ?',
      [businessDate]
    );

    for (const p of payRows) {
      const amt = Number(p.amount || 0);
      if (p.payment_method === 'CASH') summary.cashRevenue += amt;
      else if (p.payment_method === 'UPI') summary.upiRevenue += amt;
      else if (p.payment_method === 'CARD') summary.cardRevenue += amt;
    }

    const sessionCount = db.get(
      'SELECT COUNT(*) as c FROM entertainment_sessions WHERE status = "COMPLETED" AND date(created_at) = ?',
      [businessDate]
    );
    summary.gamingSessionsCount = sessionCount ? Number(sessionCount.c || 0) : 0;

    return summary;
  } catch (e) {
    return { businessDate, error: e.message };
  }
}

// =============================================================================
// OUTBOX FLUSHER (Zero-Waste Atomic Firestore Batches)
// =============================================================================

/**
 * Pushes pending outbox mutations to Cloud Firestore.
 * Bundles master/config updates, daily records into days/{date}, and checkpoint into a SINGLE atomic batch.
 */
async function flushOutbox(batchSize = 35) {
  if (isFlushingOutbox) return { inProgress: true };
  if (quotaExceededBackoffUntil && Date.now() < quotaExceededBackoffUntil) {
    return { backoff: true, error: 'Firebase quota circuit breaker active.' };
  }

  const firestore = getFirebaseFirestore();
  if (!firestore) return { success: false, error: 'Firebase not configured' };

  const authRes = await ensureAuthenticated();
  if (!authRes.success) return { success: false, error: authRes.error };

  isFlushingOutbox = true;

  try {
    const pendingItems = db.all(
      'SELECT * FROM offline_sync_outbox WHERE status = "PENDING" ORDER BY seq ASC, id ASC LIMIT ?',
      [batchSize]
    );

    if (pendingItems.length === 0) {
      return { success: true, count: 0, pushedCount: 0 };
    }

    const batch = writeBatch(firestore);
    const successfullyPrepared = [];
    const skippedItems = [];

    // In-memory aggregates for days/{date} and day_logs/{date}_{type}
    const daysAggregates = {};
    const dayLogsAggregates = {};
    let maxSeq = 0;

    for (const item of pendingItems) {
      if (item.seq && item.seq > maxSeq) maxSeq = item.seq;

      let payload = null;
      if (item.operation !== 'DELETE') {
        if (item.payload_json && item.payload_json !== 'null') {
          payload = parseJsonSafe(item.payload_json);
        }
        if (!payload) {
          payload = generatePayload(item.entity_type, item.entity_id);
        }
        if (!payload) {
          skippedItems.push(item.id);
          continue;
        }
      }

      const entityType = item.entity_type;
      const entityId = item.entity_id;

      // 1. MASTER / CONFIG (Category A) & LIVE STATE (Category B/D)
      const directCollectionMap = {
        STATION: 'stations',
        SERVICE: 'services',
        PRODUCT: 'products',
        CATEGORY: 'cafe_categories',
        MEMBERSHIP: 'memberships',
        SETTINGS: 'settings',
        CUSTOMER: 'customers',
        CUSTOMER_MEMBERSHIP: 'customer_memberships',
        LOYALTY_ACCOUNT: 'loyalty_accounts',
        INVENTORY: 'inventory',
        TOURNAMENT_PARTICIPANT: 'tournament_participants',
        TOURNAMENT_RESULT: 'tournament_results'
      };

      if (directCollectionMap[entityType]) {
        const col = directCollectionMap[entityType];
        const docRef = doc(firestore, col, String(entityId));
        if (item.operation === 'DELETE') {
          batch.set(docRef, { _deleted: true, _deleted_at: new Date().toISOString() }, { merge: true });
        } else {
          batch.set(docRef, { ...payload, _deleted: false, updatedAt: new Date().toISOString(), schemaVersion: 1 }, { merge: true });
        }
        successfullyPrepared.push(item);
        continue;
      }

      // 2. DAILY BUSINESS RECORDS (days/{date})
      if (entityType === 'BILL' || entityType === 'SESSION' || entityType === 'BUSINESS_DAY' || entityType === 'DAY_CLOSING') {
        const bdate = (payload && (payload.businessDate || payload.business_date)) || new Date().toISOString().substring(0, 10);
        if (!daysAggregates[bdate]) {
          daysAggregates[bdate] = {
            bills: {},
            sessions: {},
            businessDate: bdate,
            summary: calculateDaySummary(bdate)
          };
        }

        if (entityType === 'BILL') {
          daysAggregates[bdate].bills[String(entityId)] = payload;
        } else if (entityType === 'SESSION') {
          daysAggregates[bdate].sessions[String(entityId)] = payload;
        } else if (entityType === 'BUSINESS_DAY') {
          daysAggregates[bdate].businessDay = payload;
        } else if (entityType === 'DAY_CLOSING') {
          daysAggregates[bdate].dayClosing = payload;
        }

        successfullyPrepared.push(item);
        continue;
      }

      // 3. SEPARATE DAILY LOGS (day_logs/{date}_{type})
      const logTypes = ['AUDIT_LOG', 'EXPENSE', 'STOCK_TRANSACTION', 'LOYALTY_TRANSACTION', 'MEMBERSHIP_LEDGER', 'MEMBERSHIP_ADJUSTMENT'];
      if (logTypes.includes(entityType)) {
        const bdate = (payload && payload.businessDate) || new Date().toISOString().substring(0, 10);
        const typeKey = `${bdate}_${entityType.toLowerCase()}`;
        if (!dayLogsAggregates[typeKey]) {
          dayLogsAggregates[typeKey] = {
            businessDate: bdate,
            type: entityType,
            items: {}
          };
        }
        dayLogsAggregates[typeKey].items[String(entityId)] = payload;
        successfullyPrepared.push(item);
        continue;
      }

      // If unrecognized, skip safely
      skippedItems.push(item.id);
    }

    // Merge aggregated days documents into batch (with 800 KB size guard)
    for (const [date, dayData] of Object.entries(daysAggregates)) {
      const jsonStr = JSON.stringify(dayData);
      const isOversized = jsonStr.length > MAX_DOC_BYTES;
      const targetDocId = isOversized ? `${date}_p2` : date;
      const dayDocRef = doc(firestore, 'days', targetDocId);
      batch.set(dayDocRef, { ...dayData, updatedAt: new Date().toISOString() }, { merge: true });
    }

    // Merge aggregated day_logs documents into batch
    for (const [logKey, logData] of Object.entries(dayLogsAggregates)) {
      const jsonStr = JSON.stringify(logData);
      const isOversized = jsonStr.length > MAX_DOC_BYTES;
      const targetDocId = isOversized ? `${logKey}_p2` : logKey;
      const logDocRef = doc(firestore, 'day_logs', targetDocId);
      batch.set(logDocRef, { ...logData, updatedAt: new Date().toISOString() }, { merge: true });
    }

    // Skip unprocessable items
    if (skippedItems.length > 0) {
      db.transaction(() => {
        for (const skipId of skippedItems) {
          db.run('UPDATE offline_sync_outbox SET status = "SKIPPED", updated_at = CURRENT_TIMESTAMP WHERE id = ?', [skipId]);
        }
      });
    }

    if (successfullyPrepared.length === 0) {
      db.forceSave();
      return { success: true, pushedCount: 0, skippedCount: skippedItems.length };
    }

    // 4. ATOMIC CHECKPOINT: update sync_meta/state in the SAME batch
    const stateDocRef = doc(firestore, 'sync_meta', 'state');
    const checkpointData = {
      lastSeq: maxSeq,
      lastPushAt: new Date().toISOString(),
      installId: getInstallId(),
      schemaVersion: 1,
      appVersion: '2.0.0',
      counts: getNonDeletedEntityCounts()
    };
    batch.set(stateDocRef, checkpointData, { merge: true });

    // Commit atomic batch
    await batch.commit();
    recordMetric('write', 'outboxPush', successfullyPrepared.length + 1);

    // Update SQLite state transactionally
    const nowIso = new Date().toISOString();
    db.transaction(() => {
      for (const prep of successfullyPrepared) {
        db.run(`
          UPDATE offline_sync_outbox
          SET status = 'SYNCED', last_attempt_at = ?, updated_at = CURRENT_TIMESTAMP
          WHERE id = ?
        `, [nowIso, prep.id]);
      }
      recordSyncCheckpoint('last_pushed_seq', maxSeq);
      recordSyncCheckpoint('last_pushed_at', nowIso);
    });

    db.forceSave();

    const remainingRow = db.get('SELECT COUNT(*) as count FROM offline_sync_outbox WHERE status = "PENDING"');
    const remaining = remainingRow ? Number(remainingRow.count || 0) : 0;

    return {
      success: true,
      pushedCount: successfullyPrepared.length,
      maxSeq,
      remaining
    };
  } catch (err) {
    if (err.message && (err.message.includes('Quota exceeded') || err.message.includes('resource-exhausted') || err.message.includes('RESOURCE_EXHAUSTED'))) {
      quotaExceededBackoffUntil = Date.now() + 15 * 60 * 1000;
      metricsTracker.quotaErrors++;
      console.warn('[SYNC FLUSH] Firestore quota exceeded. Circuit breaker engaged for 15 minutes.');
    } else {
      console.warn('[SYNC FLUSH] Error pushing batch to cloud:', err.message);
    }
    return { success: false, error: err.message };
  } finally {
    isFlushingOutbox = false;
  }
}

// =============================================================================
// HISTORY BACKFILL (Full Local SQLite -> Cloud Backfill)
// =============================================================================

/**
 * Backfills ALL historical local database records into Cloud Firestore.
 * Groups by business date, chunks into throttled batches (< 400 ops per batch), commits atomically.
 */
async function backfillAllHistoryToCloud() {
  const firestore = getFirebaseFirestore();
  if (!firestore) throw new Error('Firebase Firestore not initialized');

  const authRes = await ensureAuthenticated();
  if (!authRes.success) throw new Error(`Firebase Auth failed: ${authRes.error}`);

  console.log('[BACKFILL] Starting full local history backfill to Cloud Firestore...');

  // 1. Enqueue all master data and live state
  const enqueuedCount = queueAllLocalDataForUpload();
  console.log(`[BACKFILL] Enqueued ${enqueuedCount} master/config/transaction entities.`);

  // 2. Loop through outbox and push in clean batches
  let totalPushed = 0;
  while (true) {
    const res = await flushOutbox(50);
    if (!res.success) {
      console.error('[BACKFILL] Error during outbox flush batch:', res.error);
      break;
    }
    if (res.pushedCount === 0) break;
    totalPushed += res.pushedCount;
    console.log(`[BACKFILL] Pushed batch: ${res.pushedCount} items (Total so far: ${totalPushed}). Remaining: ${res.remaining}`);
    // Throttle slightly to respect write rates
    await new Promise(r => setTimeout(r, 400));
  }

  console.log(`[BACKFILL] Complete! Total entities backed up: ${totalPushed}`);
  return { success: true, totalPushed };
}

function queueAllLocalDataForUpload() {
  let totalQueued = 0;

  // Master & Config
  const services = db.all('SELECT id FROM services');
  for (const s of services) { enqueueOutbox('SERVICE', s.id); totalQueued++; }

  const categories = db.all('SELECT id FROM cafe_categories');
  for (const c of categories) { enqueueOutbox('CATEGORY', c.id); totalQueued++; }

  const stations = db.all('SELECT id FROM stations');
  for (const s of stations) { enqueueOutbox('STATION', s.id); totalQueued++; }

  const products = db.all('SELECT id FROM products');
  for (const p of products) { enqueueOutbox('PRODUCT', p.id); totalQueued++; }

  const memberships = db.all('SELECT id FROM memberships');
  for (const m of memberships) { enqueueOutbox('MEMBERSHIP', m.id); totalQueued++; }

  enqueueOutbox('SETTINGS', 1);
  totalQueued++;

  // Live State
  const customers = db.all('SELECT id FROM customers');
  for (const c of customers) { enqueueOutbox('CUSTOMER', c.id); totalQueued++; }

  const cmList = db.all('SELECT id FROM customer_memberships');
  for (const cm of cmList) { enqueueOutbox('CUSTOMER_MEMBERSHIP', cm.id); totalQueued++; }

  const invList = db.all('SELECT product_id FROM inventory');
  for (const inv of invList) { enqueueOutbox('INVENTORY', inv.product_id); totalQueued++; }

  // All historical settled bills & completed sessions
  const bills = db.all('SELECT id FROM bills WHERE status IN ("PAID", "REFUNDED", "PARTIALLY_REFUNDED", "VOID")');
  for (const b of bills) { enqueueOutbox('BILL', b.id); totalQueued++; }

  const sessions = db.all('SELECT id FROM entertainment_sessions WHERE status = "COMPLETED"');
  for (const s of sessions) { enqueueOutbox('SESSION', s.id); totalQueued++; }

  const bdays = db.all('SELECT id FROM business_days');
  for (const bd of bdays) { enqueueOutbox('BUSINESS_DAY', bd.id); totalQueued++; }

  const expenses = db.all('SELECT id FROM expenses');
  for (const exp of expenses) { enqueueOutbox('EXPENSE', exp.id); totalQueued++; }

  db.forceSave();
  return totalQueued;
}

// =============================================================================
// REINSTALL & FIRST-TIME RESTORATION (Single POS, No Data Loss)
// =============================================================================

/**
 * Checks whether this client machine needs a first-launch initial cloud download.
 * Returns true if initial_sync_completed != '1' AND local database has 0 customers AND 0 bills.
 * (Note: stations and services are seeded by defaultCatalog on clean install, so they do NOT indicate existing user records).
 */
function isInitialSyncNeeded() {
  try {
    const meta = getSyncMetadata('initial_sync_completed');
    if (meta === '1') return false;

    const customerCount = db.get('SELECT COUNT(*) as c FROM customers WHERE COALESCE(is_deleted, 0) = 0')?.c || 0;
    const billCount = db.get('SELECT COUNT(*) as c FROM bills')?.c || 0;

    if (customerCount > 0 || billCount > 0) {
      recordSyncCheckpoint('initial_sync_completed', '1');
      return false;
    }

    return true;
  } catch (err) {
    return false;
  }
}

/**
 * Resets the sqlite_sequence counter for EVERY table in SQLite above its highest ID.
 */
function resetAllSqliteSequences() {
  try {
    const tables = db.all("SELECT name FROM sqlite_master WHERE type = 'table' AND name != 'sqlite_sequence' AND name NOT LIKE 'sqlite_%'");
    db.transaction(() => {
      for (const t of tables) {
        const tableName = t.name;
        // Verify if table has an 'id' column before executing SELECT MAX(id)
        const cols = db.all(`PRAGMA table_info(${tableName})`);
        const hasIdCol = cols && cols.some(c => c.name === 'id');
        if (hasIdCol) {
          const maxRow = db.get(`SELECT MAX(id) as maxId FROM ${tableName}`);
          if (maxRow && maxRow.maxId !== null && maxRow.maxId !== undefined) {
            const maxId = Number(maxRow.maxId);
            db.run('INSERT OR REPLACE INTO sqlite_sequence (name, seq) VALUES (?, ?)', [tableName, maxId]);
          }
        }
      }
    });
    console.log(`[SQLITE SEQUENCE] Successfully reset sequence counters for tables with auto-increment IDs.`);
  } catch (err) {
    console.warn('[SQLITE SEQUENCE] Notice resetting sqlite_sequence:', err.message);
  }
}

/**
 * Performs transactional, idempotent cloud restoration on fresh install.
 * Restores:
 * 1. Master Config (services, cafe_categories, memberships, stations, products, settings)
 * 2. Live-state tables (customers, customer_memberships, loyalty_accounts, inventory)
 * 3. Recent 30 business days of bills and sessions from days/* and day_logs/*
 * 4. Resets all sqlite_sequence counters
 * 5. Advances next invoice sequence safely above restored bills
 */
async function performInitialCloudDownload() {
  console.log('[SYNC RESTORE] Initiating cloud restoration from Cloud Firestore...');
  const firestore = getFirebaseFirestore();
  if (!firestore) throw new Error('Firebase Firestore is not initialized or configured.');

  const authRes = await ensureAuthenticated();
  if (!authRes.success) throw new Error(`Firebase Anonymous Auth failed: ${authRes.error}`);

  // 1. Read checkpoint metadata (1 read)
  const stateRef = doc(firestore, 'sync_meta', 'state');
  const stateSnap = await getDoc(stateRef);
  recordMetric('read', 'checkpoint', 1);

  let cloudSeq = 0;
  if (stateSnap.exists()) {
    const cloudState = stateSnap.data();
    cloudSeq = Number(cloudState.lastSeq || 0);
    console.log(`[SYNC RESTORE] Cloud backup checkpoint found. Last seq: ${cloudSeq}, Install: ${cloudState.installId}`);
  } else {
    console.log('[SYNC RESTORE] No checkpoint document in sync_meta/state. Proceeding to query direct cloud collections...');
  }

  // 2. Fetch master configuration collections
  const [
    servicesSnap,
    categoriesSnap,
    membershipsSnap,
    stationsSnap,
    productsSnap,
    customersSnap,
    customerMembershipsSnap,
    settingsSnap
  ] = await Promise.all([
    getDocs(collection(firestore, 'services')),
    getDocs(collection(firestore, 'cafe_categories')),
    getDocs(collection(firestore, 'memberships')),
    getDocs(collection(firestore, 'stations')),
    getDocs(collection(firestore, 'products')),
    getDocs(collection(firestore, 'customers')),
    getDocs(collection(firestore, 'customer_memberships')),
    getDocs(collection(firestore, 'settings'))
  ]);
  recordMetric('read', 'restore', 8);

  // 3. Fetch last 30 business days from days/*
  const thirtyDaysAgoIso = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().substring(0, 10);
  const daysQuery = query(
    collection(firestore, 'days'),
    where('businessDate', '>=', thirtyDaysAgoIso),
    limit(35)
  );
  const daysSnap = await getDocs(daysQuery);
  recordMetric('read', 'restore', daysSnap.size);

  const stats = {
    services: 0,
    cafe_categories: 0,
    memberships: 0,
    stations: 0,
    products: 0,
    customers: 0,
    customer_memberships: 0,
    bills: 0,
    bill_items: 0,
    payments: 0,
    entertainment_sessions: 0
  };

  const recoveredMembershipSubIds = [];

  // 4. Populate SQLite atomically with STRICT dependency hierarchy
  db.transaction(() => {
    // Stage 1: Services
    servicesSnap.forEach(snap => {
      const d = snap.data();
      if (d._deleted) return;
      const id = Number(d.id || snap.id);
      if (!id) return;
      db.run(`
        INSERT OR REPLACE INTO services (
          id, name, short_name, category, description, icon, color, billing_model,
          base_price, base_duration_mins, billing_increment_mins, min_charge, min_duration_mins,
          max_duration_mins, grace_period_mins, rounding_method, pricing_mode, display_order,
          is_active, is_archived, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `, [
        id, d.name, d.short_name || d.name, d.category || 'GAMING', d.description || '',
        d.icon || 'Gamepad2', d.color || '#38bdf8', d.billing_model || 'HOURLY',
        Number(d.base_price || 0), Number(d.base_duration_mins || 60), Number(d.billing_increment_mins || 15),
        Number(d.min_charge || 0), Number(d.min_duration_mins || 15), Number(d.max_duration_mins || 480),
        Number(d.grace_period_mins || 0), d.rounding_method || 'EXACT', d.pricing_mode || 'HOURLY',
        Number(d.display_order || 0), d.is_active ? 1 : 0, d.is_archived ? 1 : 0,
        d.updated_at || new Date().toISOString()
      ]);
      stats.services++;
    });

    const allServices = db.all('SELECT id FROM services');
    const validServiceIds = new Set(allServices.map(s => Number(s.id)));
    const defaultServiceId = allServices.length > 0 ? Number(allServices[0].id) : 1;

    // Stage 2: Cafe Categories
    categoriesSnap.forEach(snap => {
      const d = snap.data();
      if (d._deleted) return;
      const id = Number(d.id || snap.id);
      if (!id) return;
      db.run(`
        INSERT OR REPLACE INTO cafe_categories (
          id, name, description, icon, display_order, kitchen_station, is_active, is_archived, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `, [
        id, d.name, d.description || '', d.icon || 'Coffee', Number(d.display_order || 0),
        d.kitchen_station || 'CAFE', d.is_active ? 1 : 0, d.is_archived ? 1 : 0,
        d.created_at || new Date().toISOString()
      ]);
      stats.cafe_categories++;
    });

    const allCats = db.all('SELECT id FROM cafe_categories');
    const validCategoryIds = new Set(allCats.map(c => Number(c.id)));
    const defaultCategoryId = allCats.length > 0 ? Number(allCats[0].id) : null;

    // Stage 3: Memberships
    membershipsSnap.forEach(snap => {
      const d = snap.data();
      if (d._deleted) return;
      const id = Number(d.id || snap.id);
      if (!id) return;
      db.run(`
        INSERT OR REPLACE INTO memberships (
          id, name, code, description, price, duration_days, discount_percentage,
          cafe_discount_percentage, loyalty_multiplier, bonus_points,
          included_hours, included_minutes, wallet_amount, special_conditions,
          is_active, is_archived, is_deleted, is_synced, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
      `, [
        id, d.name, d.code || '', d.description || '', Number(d.price || 0),
        Number(d.duration_days || 0), Number(d.discount_percentage || 0),
        Number(d.cafe_discount_percentage || 0), Number(d.loyalty_multiplier || 1),
        Number(d.bonus_points || 0),
        Number(d.included_hours || 0), Number(d.included_minutes || 0),
        Number(d.wallet_amount || 0), d.special_conditions || null,
        d.is_active ? 1 : 0, d.is_archived ? 1 : 0, d.is_deleted ? 1 : 0,
        d.updated_at || new Date().toISOString()
      ]);
      stats.memberships++;
    });

    // Stage 4: Customers
    customersSnap.forEach(snap => {
      const d = snap.data();
      if (d._deleted) return;
      const id = Number(d.id || snap.id);
      if (!id) return;
      const cleanPhone = (d.phone && String(d.phone).trim()) ? String(d.phone).trim() : null;
      const cleanEmail = (d.email && String(d.email).trim()) ? String(d.email).trim() : null;
      db.run(`
        INSERT INTO customers (
          id, name, phone, email, address, date_of_birth, notes, total_visits,
          lifetime_spend, wallet_balance, total_playtime_mins, gender, is_archived,
          is_deleted, is_synced, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          name = COALESCE(excluded.name, customers.name),
          phone = COALESCE(customers.phone, excluded.phone),
          email = COALESCE(customers.email, excluded.email),
          address = COALESCE(customers.address, excluded.address),
          date_of_birth = COALESCE(customers.date_of_birth, excluded.date_of_birth),
          notes = COALESCE(customers.notes, excluded.notes),
          total_visits = MAX(COALESCE(customers.total_visits, 0), COALESCE(excluded.total_visits, 0)),
          lifetime_spend = MAX(COALESCE(customers.lifetime_spend, 0), COALESCE(excluded.lifetime_spend, 0)),
          wallet_balance = excluded.wallet_balance,
          total_playtime_mins = MAX(COALESCE(customers.total_playtime_mins, 0), COALESCE(excluded.total_playtime_mins, 0)),
          is_archived = excluded.is_archived,
          is_deleted = excluded.is_deleted,
          is_synced = 1,
          updated_at = excluded.updated_at
      `, [
        id, d.name, cleanPhone, cleanEmail, d.address || '', d.date_of_birth || null,
        d.notes || '', Number(d.total_visits || 0), Number(d.lifetime_spend || 0),
        Number(d.wallet_balance || 0), Number(d.total_playtime_mins || 0), d.gender || '',
        d.is_archived ? 1 : 0, d.is_deleted ? 1 : 0,
        d.created_at || new Date().toISOString(), d.updated_at || new Date().toISOString()
      ]);
      stats.customers++;

      if (d.loyalty_points !== undefined || d.lifetime_points_earned !== undefined) {
        db.run(`
          INSERT INTO loyalty_accounts (
            customer_id, points_balance, lifetime_points_earned, lifetime_points_redeemed
          ) VALUES (?, ?, ?, ?)
          ON CONFLICT(customer_id) DO UPDATE SET
            points_balance = MAX(loyalty_accounts.points_balance, excluded.points_balance),
            lifetime_points_earned = MAX(loyalty_accounts.lifetime_points_earned, excluded.lifetime_points_earned),
            lifetime_points_redeemed = MAX(loyalty_accounts.lifetime_points_redeemed, excluded.lifetime_points_redeemed)
        `, [
          id,
          Number(d.loyalty_points || 0),
          Number(d.lifetime_points_earned || 0),
          Number(d.lifetime_points_redeemed || 0)
        ]);
      }
    });

    // Stage 5: Stations (Dependent on Services)
    stationsSnap.forEach(snap => {
      const d = snap.data();
      if (d._deleted) return;
      const id = Number(d.id || snap.id);
      if (!id) return;
      let serviceId = Number(d.service_id);
      if (!serviceId || !validServiceIds.has(serviceId)) {
        serviceId = defaultServiceId;
      }
      db.run(`
        INSERT OR REPLACE INTO stations (
          id, service_id, name, code, status, location_area, maintenance_status,
          display_order, is_active, is_archived, is_synced, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
      `, [
        id, serviceId, d.name, d.code || '', d.status || 'AVAILABLE',
        d.location_area || '', d.maintenance_status || 'OPERATIONAL',
        Number(d.display_order || 0), d.is_active ? 1 : 0, d.is_archived ? 1 : 0,
        d.updated_at || new Date().toISOString()
      ]);
      stats.stations++;
    });

    // Stage 6: Products & Inventory (Dependent on Categories)
    productsSnap.forEach(snap => {
      const d = snap.data();
      if (d._deleted) return;
      const id = Number(d.id || snap.id);
      if (!id) return;
      let categoryId = Number(d.category_id);
      if (!categoryId || (validCategoryIds.size > 0 && !validCategoryIds.has(categoryId))) {
        categoryId = defaultCategoryId;
      }
      const cleanSku = (d.sku && String(d.sku).trim()) ? String(d.sku).trim() : null;
      db.run(`
        INSERT OR REPLACE INTO products (
          id, category_id, name, sku, description, price, cost_price, tax_rate,
          gst_rate, unit, prep_time_mins, is_available, is_archived, is_synced, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
      `, [
        id, categoryId, d.name, cleanSku, d.description || '',
        Number(d.price || 0), Number(d.cost_price || 0), Number(d.tax_rate || 0),
        Number(d.gst_rate || 0), d.unit || 'item', Number(d.prep_time_mins || 0),
        d.is_available ? 1 : 0, d.is_archived ? 1 : 0,
        d.updated_at || new Date().toISOString()
      ]);
      stats.products++;

      if (d.current_stock !== undefined) {
        db.run(`
          INSERT OR REPLACE INTO inventory (
            product_id, current_stock, opening_stock, low_stock_threshold, ideal_stock, unit
          ) VALUES (?, ?, ?, 5, 20, ?)
        `, [id, Number(d.current_stock || 0), Number(d.current_stock || 0), d.unit || 'item']);
      }
    });

    // Prepare lookups for Stages 6.5, 7 & 8
    const allCustomers = db.all('SELECT id FROM customers');
    const validCustomerIds = new Set(allCustomers.map(c => Number(c.id)));

    const allMemberships = db.all('SELECT id FROM memberships');
    const validMembershipIds = new Set(allMemberships.map(m => Number(m.id)));

    const allStations = db.all('SELECT id FROM stations');
    const validStationIds = new Set(allStations.map(s => Number(s.id)));
    const defaultStationId = allStations.length > 0 ? Number(allStations[0].id) : 1;

    const allUsers = db.all('SELECT id FROM users');
    const validUserIds = new Set(allUsers.map(u => Number(u.id)));
    const defaultUserId = allUsers.length > 0 ? Number(allUsers[0].id) : 1;

    const allTables = db.all('SELECT id FROM cafe_tables');
    const validTableIds = new Set(allTables.map(t => Number(t.id)));

    // Stage 6.5: Customer Memberships (Dependent on Customers and Memberships)
    if (customerMembershipsSnap && !customerMembershipsSnap.empty) {
      customerMembershipsSnap.forEach(snap => {
        const d = snap.data();
        if (d._deleted) return;
        const id = Number(d.id || snap.id);
        const customerId = Number(d.customer_id);
        const membershipId = Number(d.membership_id);
        if (!id || !customerId || !membershipId) return;
        if (!validCustomerIds.has(customerId) || !validMembershipIds.has(membershipId)) return;

        const startDate = d.start_date || new Date().toISOString().substring(0, 10);
        const expiryDate = d.expiry_date || d.end_date || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().substring(0, 10);

        db.run(`
          INSERT OR REPLACE INTO customer_memberships (
            id, customer_id, membership_id, start_date, expiry_date, status, price_paid,
            notes, remaining_hours, remaining_minutes, payment_method, payment_status,
            is_archived, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `, [
          id, customerId, membershipId, startDate, expiryDate,
          d.status || 'ACTIVE', Number(d.price_paid ?? d.amount_paid ?? 0),
          d.notes || '', Number(d.remaining_hours || 0), Number(d.remaining_minutes || 0),
          d.payment_method || 'UPI', d.payment_status || 'PAID',
          d.is_archived ? 1 : 0, d.created_at || new Date().toISOString()
        ]);
        stats.customer_memberships++;
      });
    }

    // Stage 7: Recent Days (Bills, Bill Items, Payments, Sessions)
    const allDaysData = [];
    daysSnap.forEach(snap => allDaysData.push(snap.data()));

    // Step 7A: Insert ALL Bills across all days first with validated foreign keys
    for (const dayData of allDaysData) {
      const billsObj = dayData.bills || {};
      for (const [billIdStr, b] of Object.entries(billsObj)) {
        const id = Number(b.id || billIdStr);
        if (!id) continue;

        // Foreign Key validations for bills:
        const customerId = (b.customer_id && validCustomerIds.has(Number(b.customer_id))) ? Number(b.customer_id) : null;
        const tableId = (b.table_id && validTableIds.has(Number(b.table_id))) ? Number(b.table_id) : null;
        const cashierId = (b.cashier_id && validUserIds.has(Number(b.cashier_id))) ? Number(b.cashier_id) : defaultUserId;
        const voidedBy = (b.voided_by && validUserIds.has(Number(b.voided_by))) ? Number(b.voided_by) : null;

        db.run(`
          INSERT OR REPLACE INTO bills (
            id, invoice_number, order_number, customer_id, table_id, bill_type, status,
            subtotal, discount_total, discount_breakdown_json, taxable_amount, cgst_amount,
            sgst_amount, igst_amount, round_off, grand_total, paid_amount, additional_charges_total,
            gst_enabled, notes, cashier_id, void_reason, voided_by, voided_at, is_synced, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
        `, [
          id, b.invoice_number || `VW-${id}`, b.order_number || null, customerId,
          tableId, b.bill_type || 'ENTERTAINMENT', b.status || 'PAID',
          Number(b.subtotal || 0), Number(b.discount_total || 0),
          typeof b.discount_breakdown_json === 'object' ? JSON.stringify(b.discount_breakdown_json) : (b.discount_breakdown_json || '{}'),
          Number(b.taxable_amount || 0), Number(b.cgst_amount || 0), Number(b.sgst_amount || 0),
          Number(b.igst_amount || 0), Number(b.round_off || 0), Number(b.grand_total || 0),
          Number(b.paid_amount || 0), Number(b.additional_charges_total || 0),
          b.gst_enabled ? 1 : 0, b.notes || '', cashierId,
          b.void_reason || null, voidedBy, b.voided_at || null,
          b.created_at || new Date().toISOString(), b.updated_at || new Date().toISOString()
        ]);
        stats.bills++;

        if (Array.isArray(b.items)) {
          for (const it of b.items) {
            db.run(`
              INSERT OR REPLACE INTO bill_items (
                id, bill_id, item_type, reference_id, name, variant_name, quantity,
                unit_price, discount_amount, taxable_amount, tax_rate, cgst_amount,
                sgst_amount, total_amount, modifiers_json, addons_json,
                session_duration_mins, kitchen_status, is_synced
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
            `, [
              it.id || null, id, it.item_type || 'ENTERTAINMENT', it.reference_id || null,
              it.name, it.variant_name || '', Number(it.quantity || 1),
              Number(it.unit_price || 0), Number(it.discount_amount || 0),
              Number(it.taxable_amount || 0), Number(it.tax_rate || 0),
              Number(it.cgst_amount || 0), Number(it.sgst_amount || 0),
              Number(it.total_amount || 0),
              Array.isArray(it.modifiers_json) ? JSON.stringify(it.modifiers_json) : (it.modifiers_json || '[]'),
              Array.isArray(it.addons_json) ? JSON.stringify(it.addons_json) : (it.addons_json || '[]'),
              Number(it.session_duration_mins || 0), it.kitchen_status || 'PENDING'
            ]);
            stats.bill_items++;
          }
        }

        if (Array.isArray(b.payments)) {
          for (const pay of b.payments) {
            const payCashierId = (pay.cashier_id && validUserIds.has(Number(pay.cashier_id))) ? Number(pay.cashier_id) : defaultUserId;
            db.run(`
              INSERT OR REPLACE INTO payments (
                id, bill_id, payment_method, amount, received_amount, change_amount,
                transaction_reference, notes, cashier_id, is_synced, created_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
            `, [
              pay.id || null, id, pay.payment_method || 'CASH', Number(pay.amount || 0),
              Number(pay.received_amount || 0), Number(pay.change_amount || 0),
              pay.transaction_reference || '', pay.notes || '',
              payCashierId,
              pay.created_at || new Date().toISOString()
            ]);
            stats.payments++;
          }
        }
      }
    }

    // Step 7B: Gather all valid bill IDs now safely present in local SQLite
    const allBills = db.all('SELECT id FROM bills');
    const validBillIds = new Set(allBills.map(b => Number(b.id)));

    // Step 7C: Insert Sessions (Foreign Key to station, service, bill, customer, user validated)
    for (const dayData of allDaysData) {
      const sessionsObj = dayData.sessions || {};
      for (const [sessIdStr, s] of Object.entries(sessionsObj)) {
        const id = Number(s.id || sessIdStr);
        if (!id) continue;

        let stationId = Number(s.station_id);
        if (!stationId || !validStationIds.has(stationId)) stationId = defaultStationId;

        let serviceId = Number(s.service_id);
        if (!serviceId || !validServiceIds.has(serviceId)) serviceId = defaultServiceId;

        let billId = Number(s.bill_id);
        if (!billId || !validBillIds.has(billId)) billId = null;

        let customerId = Number(s.customer_id);
        if (!customerId || !validCustomerIds.has(customerId)) customerId = null;

        let createdBy = Number(s.created_by);
        if (!createdBy || !validUserIds.has(createdBy)) createdBy = defaultUserId;

        db.run(`
          INSERT OR REPLACE INTO entertainment_sessions (
            id, station_id, service_id, bill_id, customer_id, start_time, end_time,
            pause_total_seconds, base_charge, addons_charge, discount_amount, final_amount,
            min_charge, min_charge_applied, status, notes, created_by, is_synced, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
        `, [
          id, stationId, serviceId, billId, customerId,
          s.start_time, s.end_time || null, Number(s.pause_total_seconds || 0),
          Number(s.base_charge || 0), Number(s.addons_charge || 0), Number(s.discount_amount || 0),
          Number(s.final_amount || 0), Number(s.min_charge || 0), s.min_charge_applied ? 1 : 0,
          s.status || 'COMPLETED', s.notes || '', createdBy,
          s.created_at || new Date().toISOString(), s.updated_at || new Date().toISOString()
        ]);
        stats.entertainment_sessions++;
      }
    }

    // Step 7D: Recover missing customer_memberships from restored paid MEMBERSHIP bills if cloud docs were missing
    const memBillItems = db.all(`
      SELECT bi.reference_id as membership_id, bi.total_amount, b.customer_id, b.created_at,
             m.duration_days, m.included_hours, m.included_minutes, m.name as plan_name
      FROM bill_items bi
      JOIN bills b ON bi.bill_id = b.id
      JOIN memberships m ON bi.reference_id = m.id
      WHERE bi.item_type = 'MEMBERSHIP'
        AND b.status = 'PAID'
        AND b.customer_id IS NOT NULL
      ORDER BY b.id ASC
    `);
    for (const mi of memBillItems) {
      const existingMem = db.get('SELECT id FROM customer_memberships WHERE customer_id = ? LIMIT 1', [mi.customer_id]);
      if (!existingMem) {
        const startDate = (mi.created_at || new Date().toISOString()).substring(0, 10);
        const expObj = new Date(startDate);
        expObj.setDate(expObj.getDate() + (Number(mi.duration_days) || 30));
        const expiryDate = expObj.toISOString().substring(0, 10);
        const ins = db.run(`
          INSERT INTO customer_memberships (
            customer_id, membership_id, start_date, expiry_date, status,
            price_paid, notes, remaining_hours, remaining_minutes,
            payment_method, payment_status, is_archived, created_at
          ) VALUES (?, ?, ?, ?, 'ACTIVE', ?, ?, ?, ?, 'UPI', 'PAID', 0, ?)
        `, [
          mi.customer_id,
          mi.membership_id,
          startDate,
          expiryDate,
          Number(mi.total_amount || 0),
          `Enrolled in ${mi.plan_name}`,
          Number(mi.included_hours || 0),
          Number(mi.included_minutes || 0),
          mi.created_at || new Date().toISOString()
        ]);
        if (ins && ins.lastInsertRowid) {
          recoveredMembershipSubIds.push(ins.lastInsertRowid);
          stats.customer_memberships++;
        }
      }
    }

    // Stage 7.5: Restore Settings & Receipt Layout Configuration
    if (settingsSnap && !settingsSnap.empty) {
      settingsSnap.forEach(snap => {
        const d = snap.data();
        if (!d) return;
        if (d.settings && typeof d.settings === 'object') {
          for (const [k, v] of Object.entries(d.settings)) {
            db.run(`
              INSERT OR REPLACE INTO settings (key, value, category, description, updated_at)
              VALUES (?, ?, 'SYSTEM', 'Restored from cloud', CURRENT_TIMESTAMP)
            `, [k, String(v)]);
          }
        }
        if (d.gst_settings && typeof d.gst_settings === 'object') {
          const g = d.gst_settings;
          db.run(`
            UPDATE gst_settings
            SET legal_name = COALESCE(?, legal_name),
                trade_name = COALESCE(?, trade_name),
                gstin = COALESCE(?, gstin),
                phone = COALESCE(?, phone),
                email = COALESCE(?, email),
                address_line1 = COALESCE(?, address_line1),
                address_line2 = COALESCE(?, address_line2),
                city = COALESCE(?, city),
                state = COALESCE(?, state),
                pincode = COALESCE(?, pincode),
                receipt_header_msg = COALESCE(?, receipt_header_msg),
                receipt_footer_msg = COALESCE(?, receipt_footer_msg),
                receipt_terms = COALESCE(?, receipt_terms),
                upi_id = COALESCE(?, upi_id),
                upi_qr_enabled = COALESCE(?, upi_qr_enabled),
                receipt_paper_size = COALESCE(?, receipt_paper_size),
                gst_enabled = COALESCE(?, gst_enabled),
                tax_calculation_mode = COALESCE(?, tax_calculation_mode),
                show_gstin_on_bill = COALESCE(?, show_gstin_on_bill),
                show_tax_breakdown_on_bill = COALESCE(?, show_tax_breakdown_on_bill),
                logo_url = COALESCE(?, logo_url),
                show_logo_on_receipt = COALESCE(?, show_logo_on_receipt),
                upi_payee_name = COALESCE(?, upi_payee_name),
                upi_instructions = COALESCE(?, upi_instructions),
                date_time_format = COALESCE(?, date_time_format),
                show_order_number_on_receipt = COALESCE(?, show_order_number_on_receipt),
                show_payment_status_on_receipt = COALESCE(?, show_payment_status_on_receipt),
                show_recorded_payments_on_receipt = COALESCE(?, show_recorded_payments_on_receipt),
                receipt_font_size = COALESCE(?, receipt_font_size),
                receipt_padding = COALESCE(?, receipt_padding),
                updated_at = CURRENT_TIMESTAMP
            WHERE is_active = 1
          `, [
            g.legal_name !== undefined ? g.legal_name : null,
            g.trade_name !== undefined ? g.trade_name : null,
            g.gstin !== undefined ? g.gstin : null,
            g.phone !== undefined ? g.phone : null,
            g.email !== undefined ? g.email : null,
            g.address_line1 !== undefined ? g.address_line1 : null,
            g.address_line2 !== undefined ? g.address_line2 : null,
            g.city !== undefined ? g.city : null,
            g.state !== undefined ? g.state : null,
            g.pincode !== undefined ? g.pincode : null,
            g.receipt_header_msg !== undefined ? g.receipt_header_msg : null,
            g.receipt_footer_msg !== undefined ? g.receipt_footer_msg : null,
            g.receipt_terms !== undefined ? g.receipt_terms : null,
            g.upi_id !== undefined ? g.upi_id : null,
            g.upi_qr_enabled !== undefined ? (g.upi_qr_enabled ? 1 : 0) : null,
            g.receipt_paper_size !== undefined ? g.receipt_paper_size : null,
            g.gst_enabled !== undefined ? (g.gst_enabled ? 1 : 0) : null,
            g.tax_calculation_mode !== undefined ? g.tax_calculation_mode : null,
            g.show_gstin_on_bill !== undefined ? (g.show_gstin_on_bill ? 1 : 0) : null,
            g.show_tax_breakdown_on_bill !== undefined ? (g.show_tax_breakdown_on_bill ? 1 : 0) : null,
            g.logo_url !== undefined ? g.logo_url : null,
            g.show_logo_on_receipt !== undefined ? (g.show_logo_on_receipt ? 1 : 0) : null,
            g.upi_payee_name !== undefined ? g.upi_payee_name : null,
            g.upi_instructions !== undefined ? g.upi_instructions : null,
            g.date_time_format !== undefined ? g.date_time_format : null,
            g.show_order_number_on_receipt !== undefined ? (g.show_order_number_on_receipt ? 1 : 0) : null,
            g.show_payment_status_on_receipt !== undefined ? (g.show_payment_status_on_receipt ? 1 : 0) : null,
            g.show_recorded_payments_on_receipt !== undefined ? (g.show_recorded_payments_on_receipt ? 1 : 0) : null,
            g.receipt_font_size !== undefined ? g.receipt_font_size : null,
            g.receipt_padding !== undefined ? g.receipt_padding : null
          ]);
        }
      });
    }

    // Stage 8: Reset sqlite_sequence for ALL 54 tables
    resetAllSqliteSequences();

    // Stage 9: Advance next invoice sequence safely above all restored bills
    let highestBillSeq = 1000;
    const allRestoredBills = db.all('SELECT invoice_number FROM bills WHERE invoice_number IS NOT NULL');
    for (const rb of allRestoredBills) {
      const match = rb.invoice_number.match(/(\d+)$/);
      if (match) {
        const num = parseInt(match[1], 10);
        if (!isNaN(num) && num > highestBillSeq) highestBillSeq = num;
      }
    }
    db.run('UPDATE gst_settings SET next_invoice_seq = ? WHERE is_active = 1', [highestBillSeq + 1]);
  });

  // Stage 10: Record local checkpoint alignment
  const finalCloudSeq = Number(cloudSeq || 0);
  recordSyncCheckpoint('initial_sync_completed', '1');
  recordSyncCheckpoint('last_pushed_seq', finalCloudSeq);
  recordSyncCheckpoint('last_outbox_seq', finalCloudSeq);
  recordSyncCheckpoint('last_pushed_at', new Date().toISOString());

  db.forceSave();

  for (const subId of recoveredMembershipSubIds) {
    try { enqueueOutbox('CUSTOMER_MEMBERSHIP', subId); } catch (e) {}
  }

  console.log('[SYNC RESTORE] Cloud restoration completed successfully! Stats:', stats);
  return { success: true, stats };
}

// =============================================================================
// ON-DEMAND HISTORICAL RETRIEVAL (Older than 30 Days)
// =============================================================================

/**
 * Fetches an older business day on demand (1 read) and caches into local SQLite.
 */
async function fetchOlderHistoryOnDemand(businessDate) {
  const firestore = getFirebaseFirestore();
  if (!firestore) return { success: false, error: 'Firebase not configured' };

  try {
    const dayDocRef = doc(firestore, 'days', String(businessDate));
    const daySnap = await getDoc(dayDocRef);
    recordMetric('read', 'onDemand', 1);

    if (!daySnap.exists()) {
      return { success: true, found: false, message: `No cloud records found for ${businessDate}` };
    }

    const dayData = daySnap.data();
    // Cache records into SQLite with FK validation
    const billsObj = dayData.bills || {};
    const allCustomers = db.all('SELECT id FROM customers');
    const validCustIds = new Set(allCustomers.map(c => Number(c.id)));
    const allTables = db.all('SELECT id FROM cafe_tables');
    const validTblIds = new Set(allTables.map(t => Number(t.id)));

    db.transaction(() => {
      for (const [idStr, b] of Object.entries(billsObj)) {
        const id = Number(b.id || idStr);
        if (!id) continue;
        const customerId = (b.customer_id && validCustIds.has(Number(b.customer_id))) ? Number(b.customer_id) : null;
        const tableId = (b.table_id && validTblIds.has(Number(b.table_id))) ? Number(b.table_id) : null;

        db.run(`
          INSERT OR REPLACE INTO bills (
            id, invoice_number, order_number, customer_id, table_id, bill_type, status,
            subtotal, discount_total, taxable_amount, grand_total, paid_amount, is_synced, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
        `, [
          id, b.invoice_number, b.order_number, customerId, tableId,
          b.bill_type, b.status, b.subtotal, b.discount_total, b.taxable_amount,
          b.grand_total, b.paid_amount, b.created_at
        ]);
      }
    });

    db.forceSave();
    return { success: true, found: true, billsCount: Object.keys(billsObj).length };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

// =============================================================================
// COMPATIBILITY INTERFACES & RUNTIME CONTROLLERS
// =============================================================================

async function uploadDailySummary(businessDate, summaryData) {
  const firestore = getFirebaseFirestore();
  if (!firestore) return { success: false, error: 'Firebase not configured' };
  try {
    const docRef = doc(firestore, 'days', String(businessDate));
    await setDoc(docRef, { summary: summaryData, updatedAt: new Date().toISOString() }, { merge: true });
    recordMetric('write', 'dailySummary', 1);
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

async function executeSyncPass() {
  return await flushOutbox(50);
}

function startBackgroundSync() {
  // Purely event-driven on single POS. Background timer completely removed to guarantee zero ghost reads.
  console.log('[SYNC ENGINE] Cloud sync initialized in zero-waste event-driven mode (0 ghost reads).');

  // One-time backfill check so any local customer_memberships created prior to outbox fix sync to Firestore
  try {
    if (getSyncMetadata('cm_backfill_v1') !== '1') {
      const cmRows = db.all('SELECT id, customer_id FROM customer_memberships');
      if (cmRows.length > 0) {
        for (const r of cmRows) {
          enqueueOutbox('CUSTOMER_MEMBERSHIP', r.id);
          if (r.customer_id) enqueueOutbox('CUSTOMER', r.customer_id);
        }
        console.log(`[SYNC ENGINE] Queued ${cmRows.length} customer membership record(s) for cloud persistence.`);
      }
      recordSyncCheckpoint('cm_backfill_v1', '1');
    }
  } catch (e) {
    console.warn('[SYNC ENGINE] Membership backfill check warning:', e.message);
  }
}

function stopBackgroundSync() {
  if (debouncedPushTimer) {
    clearTimeout(debouncedPushTimer);
    debouncedPushTimer = null;
  }
}

function getSyncStatus() {
  const authState = getAuthState();
  let pendingCount = 0;
  let syncedCount = 0;
  let failedCount = 0;

  try {
    const stats = db.all('SELECT status, count(*) as cnt FROM offline_sync_outbox GROUP BY status');
    stats.forEach(s => {
      if (s.status === 'PENDING') pendingCount = s.cnt;
      if (s.status === 'SYNCED') syncedCount = s.cnt;
      if (s.status === 'FAILED') failedCount = s.cnt;
    });
  } catch (e) {}

  return {
    ...authState,
    installId: getInstallId(),
    deviceId: getInstallId(),
    deviceName: os.hostname() || 'Shop POS',
    deviceCode: 'VW',
    isQuotaPaused: Boolean(quotaExceededBackoffUntil && Date.now() < quotaExceededBackoffUntil),
    quotaBackoffUntil: quotaExceededBackoffUntil,
    outbox: {
      pending: pendingCount,
      synced: syncedCount,
      failed: failedCount
    },
    lastPushedSeq: Number(getSyncMetadata('last_pushed_seq') || 0),
    initialSyncCompleted: getSyncMetadata('initial_sync_completed') === '1',
    lastPushedAt: getSyncMetadata('last_pushed_at'),
    isSyncing: isFlushingOutbox
  };
}

// Aliases for compatibility
async function downloadFromCloud() { return { success: true, pulledCount: 0 }; }
async function pullIncrementalChanges() { return { success: true, pulledCount: 0 }; }
async function pruneOldSyncChanges() { return { success: true, prunedCount: 0 }; }

module.exports = {
  generatePayload,
  getInstallId,
  getNextOutboxSeq,
  getNonDeletedEntityCounts,
  calculateDaySummary,
  enqueueOutbox,
  flushOutbox,
  backfillAllHistoryToCloud,
  queueAllLocalDataForUpload,
  isInitialSyncNeeded,
  performInitialCloudDownload,
  resetAllSqliteSequences,
  fetchOlderHistoryOnDemand,
  uploadDailySummary,
  executeSyncPass,
  startBackgroundSync,
  stopBackgroundSync,
  getSyncStatus,
  getQuotaMetrics,
  recordSyncCheckpoint,
  getSyncMetadata,
  // Compatibility exports
  getLocalDeviceId,
  getLocalDeviceName,
  getLocalDeviceCode,
  downloadFromCloud,
  pullIncrementalChanges,
  pruneOldSyncChanges
};
