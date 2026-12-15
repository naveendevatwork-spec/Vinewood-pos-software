const { all, get, run, transaction, forceSave } = require('../db/database');

/**
 * Parses an order series string like "VW-001", "VW001", "ORD-0001"
 * into prefix, numeric value, and digit padding length.
 */
function parseOrderSeries(series) {
  const str = String(series || 'VW-001').trim();
  const match = str.match(/^(.*?)(\d+)$/);

  if (match) {
    let prefix = match[1];
    if (prefix.toUpperCase() === 'VW') {
      prefix = 'VW-';
    }
    const numStr = match[2];
    const digits = Math.max(3, numStr.length);
    const num = parseInt(numStr, 10);
    return { prefix, num, digits };
  }

  // Fallback
  return {
    prefix: 'VW-',
    num: 1,
    digits: 3
  };
}

/**
 * Formats a prefix and number preserving the requested zero-padding.
 * e.g. ("VW-", 1, 3) -> "VW-001"
 * e.g. ("VW-", 8, 3) -> "VW-008"
 * e.g. ("VW-", 10, 3) -> "VW-010"
 */
function formatOrderNumber(prefix, num, digits = 3) {
  let cleanPrefix = String(prefix || 'VW-');
  if (cleanPrefix.toUpperCase() === 'VW') {
    cleanPrefix = 'VW-';
  }
  const numStr = String(num).padStart(digits, '0');
  return `${cleanPrefix}${numStr}`;
}

/**
 * Normalizes any order number string to standard VW-001 format
 * e.g. "VW008" -> "VW-008", "VW8" -> "VW-008", "VW-8" -> "VW-008"
 */
function normalizeOrderNumber(orderNum) {
  if (!orderNum) return orderNum;
  const str = String(orderNum).trim();
  const mNoHyphen = str.match(/^VW(\d+)$/i);
  if (mNoHyphen) {
    const n = parseInt(mNoHyphen[1], 10);
    return `VW-${String(n).padStart(3, '0')}`;
  }
  const mHyphen = str.match(/^VW-(\d+)$/i);
  if (mHyphen) {
    const n = parseInt(mHyphen[1], 10);
    return `VW-${String(n).padStart(3, '0')}`;
  }
  return str;
}

/**
 * Gets configured billing order settings from database.
 */
function getOrderSettings() {
  const rows = all("SELECT key, value FROM settings WHERE category = 'BILLING' OR key LIKE 'order_%'");
  const map = {};
  for (const r of rows) {
    map[r.key] = r.value;
  }

  return {
    startingSeries: map['order_series_start'] || 'VW-001',
    autoEnabled: map['order_number_auto'] !== '0', // default true
    customAllowed: map['order_custom_allowed'] !== '0' // default true
  };
}

/**
 * Computes the next available automatic order number in the standardized "VW-001" series.
 * Scans existing finalized bills to find the current maximum sequence number,
 * preserves sequence without resetting, and validates collision-free.
 */
function getNextOrderNumber() {
  const settings = getOrderSettings();
  const { prefix, num: startNum, digits } = parseOrderSeries(settings.startingSeries);

  const existingBills = all('SELECT order_number FROM bills WHERE order_number IS NOT NULL');
  let maxSeq = startNum - 1;

  for (const b of existingBills) {
    if (!b.order_number) continue;
    // Match VW-008, VW008, VW-8, VW8, or any prefix ending with digits
    const m = String(b.order_number).trim().match(/^(?:VW-?|.*?)(\d+)$/i);
    if (m) {
      const val = parseInt(m[1], 10);
      if (!isNaN(val) && val > maxSeq) {
        maxSeq = val;
      }
    }
  }

  const targetPrefix = prefix.toUpperCase() === 'VW' ? 'VW-' : prefix;
  let candidateNum = maxSeq + 1;
  let candidateStr = formatOrderNumber(targetPrefix, candidateNum, digits);

  // Safety loop against any duplicate collisions (checking both hyphenated and unhyphenated)
  while (
    get('SELECT id FROM bills WHERE LOWER(order_number) = LOWER(?) OR LOWER(order_number) = LOWER(?)', [
      candidateStr,
      candidateStr.replace('VW-', 'VW')
    ])
  ) {
    candidateNum++;
    candidateStr = formatOrderNumber(targetPrefix, candidateNum, digits);
  }

  return {
    nextOrderNumber: candidateStr,
    startingSeries: settings.startingSeries,
    autoEnabled: settings.autoEnabled,
    customAllowed: settings.customAllowed,
    prefix: targetPrefix,
    currentSeq: candidateNum,
    digits
  };
}

/**
 * Validates a custom or manual order number.
 * Ensures format valid (letters, numbers, hyphens, spaces, simple symbols)
 * and verifies uniqueness against other bills in the database.
 */
function validateOrderNumber(orderNumber, currentBillId = null) {
  if (!orderNumber || typeof orderNumber !== 'string') {
    return { valid: false, error: 'Order number is required.' };
  }

  const trimmed = normalizeOrderNumber(orderNumber.trim());
  if (trimmed.length === 0) {
    return { valid: false, error: 'Order number cannot be blank.' };
  }

  if (trimmed.length > 50) {
    return { valid: false, error: 'Order number cannot exceed 50 characters.' };
  }

  // Allowed characters: alphanumeric, space, hyphens, underscores, dots, slashes, hashes
  const validPattern = /^[A-Za-z0-9\-_./ #]+$/;
  if (!validPattern.test(trimmed)) {
    return { valid: false, error: 'Order number contains invalid characters. Use letters, numbers, hyphens, or simple symbols.' };
  }

  let existingQuery = 'SELECT id FROM bills WHERE (LOWER(order_number) = LOWER(?) OR LOWER(order_number) = LOWER(?))';
  const unhyphenated = trimmed.replace(/^VW-/i, 'VW');
  const params = [trimmed, unhyphenated];
  if (currentBillId) {
    existingQuery += ' AND id != ?';
    params.push(Number(currentBillId));
  }

  const existing = get(existingQuery, params);
  if (existing) {
    return {
      valid: false,
      error: 'Order number already exists. Please use a different order number.'
    };
  }

  return { valid: true, orderNumber: trimmed };
}

/**
 * Assigns or generates a finalized order number for a bill.
 * Handles custom manual number validation or automatic sequence increment.
 */
function assignFinalOrderNumber(requestedCustomNumber = null, billId = null) {
  if (requestedCustomNumber && typeof requestedCustomNumber === 'string' && requestedCustomNumber.trim()) {
    const val = validateOrderNumber(requestedCustomNumber, billId);
    if (!val.valid) {
      throw new Error(val.error);
    }
    return val.orderNumber;
  }

  // If no manual number requested, generate from automatic series
  const { nextOrderNumber } = getNextOrderNumber();
  return nextOrderNumber;
}

module.exports = {
  parseOrderSeries,
  formatOrderNumber,
  normalizeOrderNumber,
  getOrderSettings,
  getNextOrderNumber,
  validateOrderNumber,
  assignFinalOrderNumber
};
