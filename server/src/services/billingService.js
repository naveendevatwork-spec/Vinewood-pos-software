const { all, get, run, transaction, forceSave, roundCurrency } = require('../db/database');
const { recordAudit } = require('../middleware/audit');
const { assignFinalOrderNumber, validateOrderNumber, normalizeOrderNumber } = require('./orderNumberService');
const { enqueueOutbox } = require('./cloudSyncEngine');

function formatInvoiceNumber(seq) {
  const num = Number(seq) || 1;
  const padded = String(num).padStart(3, '0');
  return `VW-${padded}`;
}

function generateInvoiceNumber() {
  const gst = get('SELECT next_invoice_seq FROM gst_settings WHERE is_active = 1 LIMIT 1');
  let seq = gst && gst.next_invoice_seq ? Number(gst.next_invoice_seq) : 1;

  // Scan existing bills matching the VW-<digits> sequence format (e.g. VW-001, VW-002, VW-1000)
  const existingBills = all("SELECT invoice_number FROM bills WHERE invoice_number LIKE 'VW-%'");
  for (const b of existingBills) {
    if (!b.invoice_number) continue;
    // Strictly match clean VW-<digits> (ignoring legacy prefixes like year or device codes)
    const match = b.invoice_number.match(/^VW-(\d+)$/i);
    if (match) {
      const numPart = parseInt(match[1], 10);
      if (!isNaN(numPart) && numPart >= seq) {
        seq = numPart + 1;
      }
    }
  }

  // Collision safety guard: ensure candidate never collides with ANY bill in the database
  let candidate = formatInvoiceNumber(seq);
  while (get('SELECT id FROM bills WHERE invoice_number = ?', [candidate])) {
    seq++;
    candidate = formatInvoiceNumber(seq);
  }

  // Advance sequence in gst_settings atomically
  run('UPDATE gst_settings SET next_invoice_seq = ? WHERE is_active = 1', [seq + 1]);

  return candidate;
}

function createOpenBill({
  customerId = null,
  tableId = null,
  billType = 'UNIFIED',
  notes = '',
  cashierId = null,
  orderNumber = null
}) {
  return transaction(() => {
    const safeBillType = billType === 'MERCHANDISE' ? 'UNIFIED' : billType;
    let safeNotes = notes || '';
    if (billType === 'MERCHANDISE' && !safeNotes.includes('MERCHANDISE')) {
      safeNotes = safeNotes ? `${safeNotes} [MERCHANDISE]` : 'MERCHANDISE';
    }
    const invoiceNumber = generateInvoiceNumber();
    let assignedOrderNumber = null;
    if (orderNumber && typeof orderNumber === 'string' && orderNumber.trim()) {
      assignedOrderNumber = assignFinalOrderNumber(orderNumber, null);
    } else {
      assignedOrderNumber = assignFinalOrderNumber(null, null);
    }

    const gstRow = get('SELECT gst_enabled FROM gst_settings WHERE is_active = 1 LIMIT 1');
    const gstEnabled = (gstRow && gstRow.gst_enabled !== undefined && gstRow.gst_enabled !== null) ? (gstRow.gst_enabled ? 1 : 0) : 0;

    const activeDay = get("SELECT id FROM business_days WHERE status = 'OPEN' ORDER BY id DESC LIMIT 1");
    const businessDayId = activeDay ? activeDay.id : null;

    const res = run(`
      INSERT INTO bills (
        invoice_number, order_number, customer_id, table_id, bill_type, status,
        subtotal, additional_charges_total, discount_total, taxable_amount, cgst_amount, sgst_amount,
        grand_total, paid_amount, notes, cashier_id, gst_enabled, business_day_id
      ) VALUES (?, ?, ?, ?, ?, 'UNPAID', 0, 0, 0, 0, 0, 0, 0, 0, ?, ?, ?, ?)
    `, [invoiceNumber, assignedOrderNumber, customerId, tableId, safeBillType, safeNotes, cashierId, gstEnabled, businessDayId]);

    const billId = res.lastInsertRowid;

    if (tableId) {
      run("UPDATE cafe_tables SET status = 'OCCUPIED', current_bill_id = ? WHERE id = ?", [billId, tableId]);
    }

    recordAudit({
      userId: cashierId,
      action: 'CREATE_BILL',
      entityType: 'BILL',
      entityId: billId,
      newValues: { invoiceNumber, customerId, tableId }
    });

    forceSave();
    return getBillById(billId);
  });
}

function addItemToBill(billId, itemData) {
  return transaction(() => {
    const bill = get('SELECT * FROM bills WHERE id = ?', [billId]);
    if (!bill) throw new Error('Bill not found.');
    if (bill.status === 'PAID' || bill.status === 'VOID') {
      throw new Error(`Cannot add items to bill with status ${bill.status}.`);
    }

    let itemType = itemData.itemType || itemData.item_type || 'CAFE';
    let isAdditionalCharge = false;
    let additionalChargeReason = null;
    let variantName = itemData.variantName || itemData.variant_name || null;

    if (itemType === 'MERCHANDISE' || variantName === 'MERCHANDISE') {
      itemType = 'ADDON';
      variantName = 'MERCHANDISE';
    } else if (itemData.isAdditionalCharge || itemData.is_additional_charge || itemData.itemType === 'ADDITIONAL_CHARGE' || itemData.item_type === 'ADDITIONAL_CHARGE') {
      isAdditionalCharge = true;
      itemType = 'ADDON';
      additionalChargeReason = itemData.reason || itemData.additional_charge_reason || itemData.name || itemData.item_name || 'Additional Charge';
    } else if (itemType === 'SERVICE' || itemType === 'STATION' || itemType === 'GAME') {
      itemType = 'ENTERTAINMENT';
    } else if (itemType === 'ACCESSORY') {
      itemType = 'ADDON';
    } else if (itemType === 'CAFE_ITEM') {
      itemType = 'CAFE';
    }
    const referenceId = itemData.referenceId !== undefined ? itemData.referenceId : itemData.reference_id;
    const name = itemData.name || itemData.item_name || itemData.description || (isAdditionalCharge ? `Additional Charge: ${additionalChargeReason}` : 'Item');
    const quantity = Number(itemData.quantity) || 1;
    const unitPrice = itemData.unitPrice !== undefined ? Number(itemData.unitPrice) : (itemData.unit_price !== undefined ? Number(itemData.unit_price) : 0);
    const costPrice = itemData.costPrice !== undefined ? Number(itemData.costPrice) : (itemData.cost_price !== undefined ? Number(itemData.cost_price) : 0);
    const discountAmount = itemData.discountAmount !== undefined ? Number(itemData.discountAmount) : (itemData.discount_amount !== undefined ? Number(itemData.discount_amount) : 0);
    const taxRate = itemData.taxRate !== undefined ? Number(itemData.taxRate) : (isAdditionalCharge ? 0.0 : (itemData.tax_rate !== undefined ? Number(itemData.tax_rate) : 5.0));
    const modifiers = itemData.modifiers || [];
    const addons = itemData.addons || [];
    const sessionStart = itemData.sessionStart || itemData.session_start || null;
    const sessionEnd = itemData.sessionEnd || itemData.session_end || null;
    const sessionDurationMins = itemData.sessionDurationMins !== undefined ? itemData.sessionDurationMins : itemData.session_duration_mins;
    const rawCharge = itemData.rawCharge !== undefined ? Number(itemData.rawCharge) : (itemData.raw_charge !== undefined ? Number(itemData.raw_charge) : null);
    const minCharge = itemData.minCharge !== undefined ? Number(itemData.minCharge) : (itemData.min_charge !== undefined ? Number(itemData.min_charge) : null);
    const minChargeApplied = itemData.minChargeApplied ? 1 : (itemData.min_charge_applied ? 1 : 0);

    // Calculate item modifiers extra cost
    let modifierTotal = 0;
    if (Array.isArray(modifiers)) {
      modifierTotal = modifiers.reduce((acc, m) => acc + (Number(m.price || m.price_delta || m.additional_price) || 0), 0);
    }

    let effectiveUnitPrice = Number(unitPrice) || 0;
    if (itemData.basePrice !== undefined || itemData.base_price !== undefined) {
      effectiveUnitPrice = (Number(itemData.basePrice || itemData.base_price) || 0) + modifierTotal;
    } else if (itemType === 'CAFE' && referenceId) {
      const prod = get('SELECT price FROM products WHERE id = ?', [referenceId]);
      if (prod && effectiveUnitPrice === Number(prod.price) && modifierTotal > 0) {
        effectiveUnitPrice = effectiveUnitPrice + modifierTotal;
      }
    } else if (effectiveUnitPrice === 0 && modifierTotal > 0) {
      effectiveUnitPrice = modifierTotal;
    }

    const grossAmount = effectiveUnitPrice * Number(quantity);
    const taxableAmount = Math.max(0, grossAmount - Number(discountAmount));

    const gstRow = get('SELECT gst_enabled FROM gst_settings WHERE is_active = 1 LIMIT 1');
    const isGstActive = (gstRow && gstRow.gst_enabled !== undefined && gstRow.gst_enabled !== null) ? (gstRow.gst_enabled ? 1 : 0) : 0;

    const effectiveTaxRate = isGstActive ? taxRate : 0.0;
    const totalGst = isGstActive ? roundCurrency((taxableAmount * Number(effectiveTaxRate)) / 100) : 0;
    const cgst = roundCurrency(totalGst / 2);
    const sgst = roundCurrency(totalGst / 2);
    const totalItemAmount = roundCurrency(taxableAmount + totalGst);

    run(`
      INSERT INTO bill_items (
        bill_id, item_type, reference_id, name, variant_name, quantity,
        unit_price, cost_price, discount_amount, taxable_amount, tax_rate,
        cgst_amount, sgst_amount, igst_amount, total_amount, modifiers_json,
        addons_json, raw_charge, min_charge, min_charge_applied,
        is_additional_charge, additional_charge_reason,
        session_start, session_end, session_duration_mins, kitchen_status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'NEW')
    `, [
      billId, itemType, referenceId, name, variantName, quantity,
      effectiveUnitPrice, costPrice, discountAmount, taxableAmount, effectiveTaxRate,
      cgst, sgst, totalItemAmount,
      JSON.stringify(modifiers), JSON.stringify(addons),
      rawCharge, minCharge, minChargeApplied,
      isAdditionalCharge ? 1 : 0, additionalChargeReason,
      sessionStart, sessionEnd, sessionDurationMins
    ]);

    // Recalculate bill header totals
    recalculateBill(billId);

    forceSave();
    return getBillById(billId);
  });
}


function recalculateBill(billId, couponCode = null, manualDiscount = undefined) {
  const bill = get('SELECT * FROM bills WHERE id = ?', [billId]);
  const gstRow = get('SELECT gst_enabled FROM gst_settings WHERE is_active = 1 LIMIT 1');
  const isGstActive = (gstRow && gstRow.gst_enabled !== undefined && gstRow.gst_enabled !== null) ? (gstRow.gst_enabled ? 1 : 0) : 0;
  const items = all('SELECT * FROM bill_items WHERE bill_id = ?', [billId]);

  let subtotal = 0;
  let additionalChargesTotal = 0;
  let totalItemDiscounts = 0;
  let taxable = 0;
  let cgst = 0;
  let sgst = 0;

  for (const item of items) {
    const q = Number(item.quantity) || 1;
    const uPrice = Number(item.unit_price) || 0;
    const itemDisc = Number(item.discount_amount) || 0;
    const lineTotal = roundCurrency(q * uPrice);

    if (item.item_type === 'DISCOUNT') {
      totalItemDiscounts += Math.abs(lineTotal);
    } else if (item.is_additional_charge) {
      additionalChargesTotal += lineTotal;
      const itemTaxable = lineTotal - itemDisc;
      taxable += itemTaxable;
      if (isGstActive === 1) {
        const taxRate = Number(item.tax_rate) || 0;
        const itGst = roundCurrency((itemTaxable * taxRate) / 100);
        cgst += roundCurrency(itGst / 2);
        sgst += roundCurrency(itGst / 2);
      }
    } else {
      subtotal += lineTotal;
      totalItemDiscounts += itemDisc;
      const itemTaxable = Math.max(0, lineTotal - itemDisc);
      taxable += itemTaxable;
      if (isGstActive === 1) {
        const defaultTax = item.item_type === 'ENTERTAINMENT' ? 18.0 : 5.0;
        const taxRate = (item.tax_rate !== undefined && Number(item.tax_rate) > 0) ? Number(item.tax_rate) : defaultTax;
        const itGst = roundCurrency((itemTaxable * taxRate) / 100);
        cgst += roundCurrency(itGst / 2);
        sgst += roundCurrency(itGst / 2);
      }
    }
  }

  let billLevelDiscount = 0;
  if (manualDiscount !== undefined && manualDiscount !== null) {
    billLevelDiscount = Number(manualDiscount) || 0;
  } else if (bill && bill.discount_total !== undefined && bill.discount_total !== null) {
    // Preserve existing discount already recorded on the bill header
    billLevelDiscount = Math.max(0, roundCurrency(Number(bill.discount_total) - totalItemDiscounts));
  }
  let couponDiscount = 0;

  if (couponCode) {
    const coupon = get('SELECT * FROM coupons WHERE code = ? AND is_active = 1', [couponCode]);
    if (coupon) {
      if ((subtotal + additionalChargesTotal) >= (coupon.min_purchase || 0)) {
        if (coupon.discount_type === 'PERCENTAGE') {
          couponDiscount = ((subtotal + additionalChargesTotal) * coupon.discount_value) / 100;
          if (coupon.max_discount) couponDiscount = Math.min(couponDiscount, coupon.max_discount);
        } else {
          couponDiscount = coupon.discount_value;
        }
      }
    }
  }

  billLevelDiscount += couponDiscount;
  const discountTotal = roundCurrency(totalItemDiscounts + billLevelDiscount);

  // If bill-level discount applies, scale taxable and taxes proportionally
  if (billLevelDiscount > 0 && taxable > 0) {
    const scale = Math.max(0, 1 - (billLevelDiscount / taxable));
    taxable = Math.max(0, taxable - billLevelDiscount);
    if (isGstActive) {
      cgst = roundCurrency(cgst * scale);
      sgst = roundCurrency(sgst * scale);
    } else {
      cgst = 0;
      sgst = 0;
    }
  }

  if (!isGstActive) {
    cgst = 0;
    sgst = 0;
    taxable = Math.max(0, subtotal + additionalChargesTotal - discountTotal);
  }

  const rawGrandTotal = roundCurrency(
    isGstActive
      ? (taxable + cgst + sgst)
      : Math.max(0, subtotal + additionalChargesTotal - discountTotal)
  );
  const roundedGrandTotal = Math.round(rawGrandTotal);
  const roundOff = roundCurrency(roundedGrandTotal - rawGrandTotal);

  run(`
    UPDATE bills
    SET subtotal = ?, additional_charges_total = ?, discount_total = ?, taxable_amount = ?,
        cgst_amount = ?, sgst_amount = ?, round_off = ?, grand_total = ?, gst_enabled = ?,
        updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `, [
    roundCurrency(subtotal),
    roundCurrency(additionalChargesTotal),
    roundCurrency(discountTotal),
    roundCurrency(taxable),
    roundCurrency(cgst),
    roundCurrency(sgst),
    roundOff,
    roundedGrandTotal,
    isGstActive ? 1 : 0,
    billId
  ]);

  if (!isGstActive) {
    run(`
      UPDATE bill_items
      SET cgst_amount = 0, sgst_amount = 0, igst_amount = 0, tax_rate = 0, total_amount = taxable_amount
      WHERE bill_id = ?
    `, [billId]);
  }
}

function computeBillSpendingBreakdown(bill, items = [], payments = []) {
  if (!bill) return null;

  const rawItems = items || [];
  const rawPayments = payments || [];

  let entertainmentSpend = 0;
  let cafeSpend = 0;
  let accessoriesSpend = 0;
  let additionalChargesSpend = 0;
  let merchandiseSpend = 0;

  const entertainmentItems = [];
  const accessoryItems = [];
  const cafeItems = [];
  const merchandiseItems = [];
  const adjustments = [];

  for (const item of rawItems) {
    const q = Number(item.quantity) || 1;
    const uPrice = Number(item.unit_price) || 0;
    const totalAmt = Number(item.total_amount != null ? item.total_amount : (uPrice * q)) || 0;

    const itType = item.item_type;
    const isAddCharge = Boolean(item.is_additional_charge);

    if (isAddCharge) {
      additionalChargesSpend += totalAmt;
      adjustments.push({
        itemId: item.id,
        type: 'ADDITIONAL_CHARGE',
        reason: item.additional_charge_reason || item.name,
        amount: roundCurrency(totalAmt),
        date: item.created_at || bill.created_at
      });
    } else if (itType === 'ENTERTAINMENT' || itType === 'SERVICE' || itType === 'STATION') {
      entertainmentSpend += totalAmt;
      entertainmentItems.push({
        itemId: item.id,
        serviceName: item.name,
        stationName: item.station_name || null,
        durationMins: item.session_duration_mins || 0,
        startTime: item.session_start || null,
        endTime: item.session_end || null,
        unitPrice: uPrice,
        rawCharge: item.raw_charge != null ? Number(item.raw_charge) : null,
        minCharge: item.min_charge != null ? Number(item.min_charge) : null,
        minChargeApplied: Boolean(item.min_charge_applied),
        finalCharge: roundCurrency(totalAmt)
      });
    } else if (item.variant_name === 'MERCHANDISE' || itType === 'MERCHANDISE') {
      merchandiseSpend += totalAmt;
      merchandiseItems.push({
        itemId: item.id,
        productId: item.reference_id,
        productName: item.name,
        quantity: q,
        unitPrice: uPrice,
        totalAmount: roundCurrency(totalAmt)
      });
    } else if (itType === 'ADDON' || itType === 'ACCESSORY') {
      accessoriesSpend += totalAmt;
      accessoryItems.push({
        itemId: item.id,
        accessoryName: item.name,
        quantity: q,
        unitPrice: uPrice,
        totalAmount: roundCurrency(totalAmt)
      });
    } else if (itType === 'CAFE' || itType === 'PRODUCT') {
      cafeSpend += totalAmt;
      let modifiersList = [];
      if (Array.isArray(item.modifiers)) {
        modifiersList = item.modifiers;
      } else if (typeof item.modifiers_json === 'string') {
        try { modifiersList = JSON.parse(item.modifiers_json); } catch (e) { modifiersList = []; }
      }
      cafeItems.push({
        itemId: item.id,
        productName: item.name,
        variantName: item.variant_name || null,
        quantity: q,
        unitPrice: uPrice,
        modifiers: modifiersList,
        totalAmount: roundCurrency(totalAmt)
      });
    } else if (itType === 'DISCOUNT') {
      adjustments.push({
        itemId: item.id,
        type: 'LINE_DISCOUNT',
        reason: item.name,
        amount: roundCurrency(totalAmt),
        date: item.created_at || bill.created_at
      });
    }
  }

  const grandTotal = Number(bill.grand_total) || 0;
  const paidAmount = Number(bill.paid_amount) || 0;
  const outstandingBalance = Math.max(0, roundCurrency(grandTotal - paidAmount));

  return {
    billId: bill.id,
    invoiceNumber: bill.invoice_number,
    orderNumber: bill.order_number,
    customerId: bill.customer_id,
    customerName: bill.customer_name,
    customerPhone: bill.customer_phone,
    tableId: bill.table_id,
    tableNumber: bill.table_number,
    billType: bill.bill_type,
    status: bill.status,
    gstEnabled: (() => {
      const gstRow = get('SELECT gst_enabled FROM gst_settings WHERE is_active = 1 LIMIT 1');
      const masterGst = (gstRow && gstRow.gst_enabled !== undefined && gstRow.gst_enabled !== null) ? (gstRow.gst_enabled ? 1 : 0) : 0;
      return Boolean(masterGst === 1 && (bill.gst_enabled !== undefined && bill.gst_enabled !== null ? (bill.gst_enabled ? 1 : 0) : masterGst) === 1);
    })(),
    subtotal: roundCurrency(Number(bill.subtotal) || 0),
    totalEntertainmentSpend: roundCurrency(entertainmentSpend),
    totalCafeSpend: roundCurrency(cafeSpend),
    totalMerchandiseSpend: roundCurrency(merchandiseSpend),
    totalAccessoriesSpend: roundCurrency(accessoriesSpend),
    totalAdditionalCharges: roundCurrency(additionalChargesSpend),
    discountTotal: roundCurrency(Number(bill.discount_total) || 0),
    taxableAmount: roundCurrency(Number(bill.taxable_amount) || 0),
    cgstAmount: roundCurrency(Number(bill.cgst_amount) || 0),
    sgstAmount: roundCurrency(Number(bill.sgst_amount) || 0),
    roundOff: roundCurrency(Number(bill.round_off) || 0),
    grandTotal: roundCurrency(grandTotal),
    paidAmount: roundCurrency(paidAmount),
    outstandingBalance: roundCurrency(outstandingBalance),
    entertainmentItems,
    accessoryItems,
    cafeItems,
    merchandiseItems,
    adjustments,
    payments: rawPayments,
    createdAt: bill.created_at
  };
}

function computeCustomerSpendingBreakdown(customerId) {
  const customer = get(`
    SELECT c.*, la.points_balance,
           m.name as membership_name, m.code as membership_code
    FROM customers c
    LEFT JOIN loyalty_accounts la ON c.id = la.customer_id
    LEFT JOIN customer_memberships cm ON c.id = cm.customer_id AND cm.is_archived = 0 AND cm.status = 'ACTIVE' AND cm.expiry_date >= date('now')
    LEFT JOIN memberships m ON cm.membership_id = m.id
    WHERE c.id = ?
  `, [customerId]);

  if (!customer) return null;

  // Retrieve all non-void bills for this customer
  const bills = all(`
    SELECT b.*, t.table_number, u.name as cashier_name
    FROM bills b
    LEFT JOIN cafe_tables t ON b.table_id = t.id
    LEFT JOIN users u ON b.cashier_id = u.id
    WHERE b.customer_id = ? AND b.status != 'VOID'
    ORDER BY b.id DESC
  `, [customerId]);

  let totalEntertainmentSpend = 0;
  let totalCafeSpend = 0;
  let totalMerchandiseSpend = 0;
  let totalAccessoriesSpend = 0;
  let totalAdditionalCharges = 0;
  let totalDiscounts = 0;
  let totalTaxes = 0;
  let overallGrandTotal = 0;
  let totalPaidAmount = 0;
  let totalCompletedEntertainmentMinutes = 0;

  const allEntertainmentSessions = [];
  const allAccessoriesUsed = [];
  const allCafePurchases = [];
  const allMerchandisePurchases = [];
  const allDiscountsAndAdjustments = [];
  const billSummaries = [];

  for (const b of bills) {
    const items = all('SELECT * FROM bill_items WHERE bill_id = ? ORDER BY id ASC', [b.id]);
    const payments = all('SELECT * FROM payments WHERE bill_id = ? ORDER BY id ASC', [b.id]);
    const billBreakdown = computeBillSpendingBreakdown(b, items, payments);

    totalEntertainmentSpend += billBreakdown.totalEntertainmentSpend;
    totalCafeSpend += billBreakdown.totalCafeSpend;
    totalMerchandiseSpend += billBreakdown.totalMerchandiseSpend || 0;
    totalAccessoriesSpend += billBreakdown.totalAccessoriesSpend;
    totalAdditionalCharges += billBreakdown.totalAdditionalCharges;
    totalDiscounts += billBreakdown.discountTotal;
    totalTaxes += (billBreakdown.cgstAmount + billBreakdown.sgstAmount);
    overallGrandTotal += billBreakdown.grandTotal;
    totalPaidAmount += billBreakdown.paidAmount;

    billBreakdown.entertainmentItems.forEach(it => {
      const mins = Number(it.durationMins) || 0;
      totalCompletedEntertainmentMinutes += mins;
      allEntertainmentSessions.push({
        ...it,
        billId: b.id,
        invoiceNumber: b.invoice_number,
        date: b.created_at
      });
    });

    billBreakdown.accessoryItems.forEach(it => {
      allAccessoriesUsed.push({
        ...it,
        billId: b.id,
        invoiceNumber: b.invoice_number,
        date: b.created_at
      });
    });

    billBreakdown.cafeItems.forEach(it => {
      allCafePurchases.push({
        ...it,
        billId: b.id,
        invoiceNumber: b.invoice_number,
        date: b.created_at
      });
    });

    (billBreakdown.merchandiseItems || []).forEach(it => {
      allMerchandisePurchases.push({
        ...it,
        billId: b.id,
        invoiceNumber: b.invoice_number,
        date: b.created_at
      });
    });

    billBreakdown.adjustments.forEach(it => {
      allDiscountsAndAdjustments.push({
        ...it,
        billId: b.id,
        invoiceNumber: b.invoice_number,
        date: b.created_at
      });
    });

    billSummaries.push(billBreakdown);
  }

  // Cross-verify with completed sessions in entertainment_sessions
  const directSessionsMins = get(`
    SELECT COALESCE(SUM(ROUND((julianday(end_time) - julianday(start_time)) * 1440 - (pause_total_seconds / 60))), 0) as direct_mins
    FROM entertainment_sessions
    WHERE customer_id = ? AND status = 'COMPLETED' AND end_time IS NOT NULL
  `, [customerId]);
  if (directSessionsMins && directSessionsMins.direct_mins > totalCompletedEntertainmentMinutes) {
    totalCompletedEntertainmentMinutes = Math.round(directSessionsMins.direct_mins);
  }

  // Section 13: Eligible Lifetime Spending is strictly Entertainment + Cafe + Merchandise (excluding Membership Purchase fees)
  const eligibleLifetimeSpend = roundCurrency(totalEntertainmentSpend + totalCafeSpend + totalMerchandiseSpend);
  const eligibleLifetimeCollected = roundCurrency(Math.min(eligibleLifetimeSpend, totalPaidAmount));
  const totalOutstandingBalance = Math.max(0, roundCurrency(overallGrandTotal - totalPaidAmount));

  // Section 9: Membership Purchase Payment Information
  const activeCm = get(`
    SELECT cm.*, m.name as plan_name, m.code as plan_code, m.price as plan_price,
           m.duration_days, m.discount_percentage, m.cafe_discount_percentage,
           m.included_hours, m.included_minutes, m.wallet_amount, m.bonus_points
    FROM customer_memberships cm
    JOIN memberships m ON cm.membership_id = m.id
    WHERE cm.customer_id = ? AND cm.is_archived = 0
    ORDER BY cm.id DESC LIMIT 1
  `, [customerId]) || get(`
    SELECT cm.*, m.name as plan_name, m.code as plan_code, m.price as plan_price,
           m.duration_days, m.discount_percentage, m.cafe_discount_percentage,
           m.included_hours, m.included_minutes, m.wallet_amount, m.bonus_points
    FROM customer_memberships cm
    JOIN memberships m ON cm.membership_id = m.id
    WHERE cm.customer_id = ?
    ORDER BY cm.id DESC LIMIT 1
  `, [customerId]);

  const membershipBills = all(`
    SELECT b.*, p.id as payment_id, p.amount as payment_amt, p.received_amount,
           p.payment_method, p.transaction_reference, p.created_at as payment_created_at
    FROM bills b
    LEFT JOIN payments p ON b.id = p.bill_id
    WHERE b.customer_id = ? AND (
      b.bill_type = 'MEMBERSHIP' OR
      (SELECT COUNT(*) FROM bill_items bi WHERE bi.bill_id = b.id AND bi.item_type = 'MEMBERSHIP') > 0 OR
      b.notes LIKE '%Membership%'
    ) AND b.status != 'VOID'
    ORDER BY b.id DESC
  `, [customerId]);

  const membershipPayments = [];
  let membershipAmountPaid = 0;
  const originalMembershipPrice = activeCm ? Number(activeCm.plan_price || 0) : 0;

  for (const mb of membershipBills) {
    const amt = Number(mb.payment_amt || mb.paid_amount || 0);
    if (amt > 0) {
      membershipAmountPaid += amt;
      membershipPayments.push({
        id: mb.payment_id || mb.id,
        paymentDate: mb.payment_created_at || mb.created_at,
        amount: roundCurrency(amt),
        paymentMethod: mb.payment_method || 'UPI',
        transactionReference: mb.transaction_reference || mb.invoice_number,
        paymentStatus: mb.status === 'PAID' ? 'PAID' : (mb.paid_amount > 0 ? 'PARTIALLY_PAID' : 'UNPAID')
      });
    }
  }

  // If no formal bill payments were recorded but cm.price_paid is stored, include it
  if (membershipPayments.length === 0 && activeCm && Number(activeCm.price_paid) > 0) {
    const amt = Number(activeCm.price_paid);
    membershipAmountPaid = amt;
    membershipPayments.push({
      id: `cm-${activeCm.id}`,
      paymentDate: activeCm.created_at || activeCm.start_date,
      amount: roundCurrency(amt),
      paymentMethod: activeCm.payment_method || 'UPI',
      transactionReference: `MEM-${activeCm.id}`,
      paymentStatus: activeCm.payment_status || (amt >= originalMembershipPrice ? 'PAID' : 'PARTIALLY_PAID')
    });
  }

  const remainingMembershipDue = Math.max(0, roundCurrency(originalMembershipPrice - membershipAmountPaid));
  let membershipPaymentStatus = 'UNPAID';
  if (originalMembershipPrice > 0) {
    if (remainingMembershipDue === 0) {
      membershipPaymentStatus = 'PAID';
    } else if (membershipAmountPaid > 0) {
      membershipPaymentStatus = 'PARTIALLY_PAID';
    } else {
      membershipPaymentStatus = 'UNPAID';
    }
  } else if (!activeCm) {
    membershipPaymentStatus = 'NO_PLAN';
  } else {
    membershipPaymentStatus = 'PAID';
  }

  // Section 10: Entertainment Summary Details
  const entHours = Math.floor(totalCompletedEntertainmentMinutes / 60);
  const entRemMinutes = totalCompletedEntertainmentMinutes % 60;
  const totalEntertainmentTimeFormatted = `${entHours} Hours ${entRemMinutes} Minutes`;

  const servicesUsedRows = all(`
    SELECT DISTINCT s.name FROM entertainment_sessions es
    JOIN services s ON es.service_id = s.id
    WHERE es.customer_id = ?
  `, [customerId]);
  const servicesUsed = servicesUsedRows.map(r => r.name);

  const completedSessionsRow = get(`
    SELECT COUNT(*) as cnt, MAX(end_time) as last_visit
    FROM entertainment_sessions
    WHERE customer_id = ? AND status = 'COMPLETED'
  `, [customerId]);
  const completedSessionsCount = completedSessionsRow?.cnt || allEntertainmentSessions.length;
  const lastEntertainmentVisit = completedSessionsRow?.last_visit || (allEntertainmentSessions[0]?.date || null);

  // Section 11: Cafe Summary Details
  const cafeBills = billSummaries.filter(b => b.totalCafeSpend > 0);
  const totalCafeOrders = cafeBills.length;
  const lastCafePurchase = allCafePurchases.length > 0 ? allCafePurchases[0].date : null;
  const cafeOrders = cafeBills.map(b => ({
    billId: b.billId,
    invoiceNumber: b.invoiceNumber,
    orderNumber: b.orderNumber,
    date: b.createdAt,
    items: b.cafeItems,
    amount: b.totalCafeSpend,
    paymentStatus: b.status
  }));

  // Section 12: Merchandise Summary Details
  const merchBills = billSummaries.filter(b => (b.totalMerchandiseSpend || 0) > 0);
  const totalMerchandiseOrders = merchBills.length;
  const lastMerchandisePurchase = allMerchandisePurchases.length > 0 ? allMerchandisePurchases[0].date : null;
  const merchandiseOrders = merchBills.map(b => ({
    billId: b.billId,
    invoiceNumber: b.invoiceNumber,
    orderNumber: b.orderNumber,
    date: b.createdAt,
    items: b.merchandiseItems,
    amount: b.totalMerchandiseSpend,
    paymentStatus: b.status
  }));

  // Section 14: Member Wallet, Hours and Loyalty Feature Support
  const planFeatures = {
    hasWallet: Boolean(activeCm && (Number(activeCm.wallet_amount || 0) > 0 || Number(customer.wallet_balance || 0) > 0)),
    hasHours: Boolean(activeCm && (Number(activeCm.included_hours || 0) > 0 || Number(activeCm.remaining_hours || 0) > 0 || Number(activeCm.remaining_minutes || 0) > 0)),
    hasLoyalty: Boolean((Number(customer.points_balance || 0) > 0) || (activeCm && (Number(activeCm.bonus_points || 0) > 0 || Number(activeCm.loyalty_multiplier || 1) > 1))),
    hasDiscount: Boolean(activeCm && (Number(activeCm.discount_percentage || 0) > 0 || Number(activeCm.cafe_discount_percentage || 0) > 0)),
    remainingHours: activeCm ? Number(activeCm.remaining_hours || 0) : 0,
    remainingMinutes: activeCm ? Number(activeCm.remaining_minutes || 0) : 0,
    walletBalance: Number(customer.wallet_balance || 0),
    loyaltyPoints: Number(customer.points_balance || 0),
    membershipDiscount: activeCm ? (Number(activeCm.discount_percentage || activeCm.cafe_discount_percentage || 5)) : 0
  };

  // Section 15: Clean Chronological Unified Transaction History
  const unifiedTransactions = [];
  for (const b of billSummaries) {
    let tType = 'OTHER';
    if (b.billType === 'MEMBERSHIP' || (b.notes && b.notes.includes('Membership'))) {
      tType = 'MEMBERSHIP';
    } else if (b.totalEntertainmentSpend > 0 && b.totalCafeSpend === 0 && (b.totalMerchandiseSpend || 0) === 0) {
      tType = 'ENTERTAINMENT';
    } else if (b.totalCafeSpend > 0 && b.totalEntertainmentSpend === 0 && (b.totalMerchandiseSpend || 0) === 0) {
      tType = 'CAFE';
    } else if ((b.totalMerchandiseSpend || 0) > 0 && b.totalEntertainmentSpend === 0 && b.totalCafeSpend === 0) {
      tType = 'MERCHANDISE';
    } else if (b.totalEntertainmentSpend > 0) {
      tType = 'ENTERTAINMENT';
    } else if (b.totalCafeSpend > 0) {
      tType = 'CAFE';
    } else if ((b.totalMerchandiseSpend || 0) > 0) {
      tType = 'MERCHANDISE';
    }

    unifiedTransactions.push({
      id: b.billId,
      billId: b.billId,
      date: b.createdAt,
      orderNumber: b.orderNumber,
      invoiceNumber: b.invoiceNumber,
      type: tType,
      amount: b.grandTotal,
      amountPaid: b.paidAmount,
      outstandingBalance: b.outstandingBalance,
      status: b.status,
      itemsCount: (b.entertainmentItems.length + b.cafeItems.length + b.merchandiseItems.length + b.accessoryItems.length)
    });
  }

  for (const mp of membershipPayments) {
    if (typeof mp.id === 'string' && mp.id.startsWith('cm-')) {
      unifiedTransactions.push({
        id: mp.id,
        billId: null,
        date: mp.paymentDate,
        orderNumber: null,
        invoiceNumber: mp.transactionReference,
        type: 'MEMBERSHIP',
        amount: mp.amount,
        amountPaid: mp.amount,
        outstandingBalance: 0,
        status: 'PAID',
        itemsCount: 1
      });
    }
  }

  unifiedTransactions.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  return {
    customerId: customer.id,
    customerName: customer.name,
    customerPhone: customer.phone,
    customerEmail: customer.email,
    membershipName: customer.membership_name || (activeCm ? activeCm.plan_name : null),
    membershipCode: customer.membership_code || (activeCm ? activeCm.plan_code : null),
    pointsBalance: customer.points_balance || 0,
    billsCount: bills.length,
    totalCompletedEntertainmentMinutes: Math.round(totalCompletedEntertainmentMinutes),
    totalEntertainmentTimeFormatted,
    totalEntertainmentSpend: roundCurrency(totalEntertainmentSpend),
    servicesUsed,
    completedSessionsCount,
    lastEntertainmentVisit,
    totalCafeSpend: roundCurrency(totalCafeSpend),
    totalCafeOrders,
    lastCafePurchase,
    cafeOrders,
    totalMerchandiseSpend: roundCurrency(totalMerchandiseSpend),
    totalMerchandiseOrders,
    lastMerchandisePurchase,
    merchandiseOrders,
    totalAccessoriesSpend: roundCurrency(totalAccessoriesSpend),
    eligibleLifetimeSpend,
    eligibleLifetimeCollected,
    totalAdditionalCharges: roundCurrency(totalAdditionalCharges),
    totalDiscounts: roundCurrency(totalDiscounts),
    totalTaxes: roundCurrency(totalTaxes),
    overallGrandTotal: roundCurrency(overallGrandTotal),
    totalPaidAmount: roundCurrency(totalPaidAmount),
    totalOutstandingBalance: roundCurrency(totalOutstandingBalance),
    membershipPurchase: {
      planName: activeCm ? activeCm.plan_name : 'No Active Plan',
      originalPrice: roundCurrency(originalMembershipPrice),
      amountPaid: roundCurrency(membershipAmountPaid),
      remainingDue: roundCurrency(remainingMembershipDue),
      paymentStatus: membershipPaymentStatus,
      payments: membershipPayments
    },
    planFeatures,
    transactionHistory: unifiedTransactions,
    entertainmentSessions: allEntertainmentSessions,
    accessoriesUsed: allAccessoriesUsed,
    cafePurchases: allCafePurchases,
    merchandisePurchases: allMerchandisePurchases,
    discountsAndAdjustments: allDiscountsAndAdjustments,
    bills: billSummaries
  };
}

function getBillById(billId) {
  const bill = get(`
    SELECT b.*, c.name as customer_name, c.phone as customer_phone,
           m.name as membership_name,
           t.table_number, u.name as cashier_name
    FROM bills b
    LEFT JOIN customers c ON b.customer_id = c.id
    LEFT JOIN customer_memberships cm ON c.id = cm.customer_id AND cm.status = 'ACTIVE' AND cm.expiry_date >= date('now')
    LEFT JOIN memberships m ON cm.membership_id = m.id
    LEFT JOIN cafe_tables t ON b.table_id = t.id
    LEFT JOIN users u ON b.cashier_id = u.id
    WHERE b.id = ?
  `, [billId]);

  if (!bill) return null;

  const items = all('SELECT * FROM bill_items WHERE bill_id = ? ORDER BY id ASC', [billId]);
  const payments = all('SELECT * FROM payments WHERE bill_id = ? ORDER BY id ASC', [billId]);
  const refunds = all('SELECT * FROM refunds WHERE bill_id = ? ORDER BY id ASC', [billId]);

  const spendingBreakdown = computeBillSpendingBreakdown(bill, items, payments);

  return {
    ...bill,
    order_number: normalizeOrderNumber(bill.order_number),
    items: items.map(item => ({
      ...item,
      modifiers: JSON.parse(item.modifiers_json || '[]'),
      addons: JSON.parse(item.addons_json || '[]')
    })),
    payments,
    refunds,
    spendingBreakdown
  };
}

function processPayment(billId, {
  payments = [], // array of { method, amount, receivedAmount, reference }
  notes = '',
  cashierId = null,
  orderNumber = null,
  customerId = undefined,
  manualDiscount = undefined,
  discountTotal = undefined
}) {
  return transaction(() => {
    // 1. Recalculate bill header totals first, preserving any applied discount
    const discountToUse = manualDiscount !== undefined ? manualDiscount : discountTotal;
    recalculateBill(billId, null, discountToUse);

    let bill = get('SELECT * FROM bills WHERE id = ?', [billId]);
    if (!bill) throw new Error('Bill not found.');
    if (bill.status === 'PAID') throw new Error('Bill is already paid.');
    if (bill.status === 'VOID') throw new Error('Cannot accept payment on a voided bill.');

    if (customerId !== undefined) {
      const parsedCustId = customerId ? Number(customerId) : null;
      run('UPDATE bills SET customer_id = ? WHERE id = ?', [parsedCustId, billId]);
      bill = get('SELECT * FROM bills WHERE id = ?', [billId]);
    }

    // 2. Finalize Order Number in standard VW-001 format
    let finalizedOrderNumber = bill.order_number;
    if (orderNumber && typeof orderNumber === 'string' && orderNumber.trim()) {
      finalizedOrderNumber = assignFinalOrderNumber(orderNumber, billId);
    } else if (!finalizedOrderNumber) {
      finalizedOrderNumber = assignFinalOrderNumber(null, billId);
    }
    finalizedOrderNumber = normalizeOrderNumber(finalizedOrderNumber);

    run('UPDATE bills SET order_number = ? WHERE id = ?', [finalizedOrderNumber, billId]);

    let totalPaidNow = 0;

    for (const p of payments) {
      const amt = roundCurrency(Number(p.amount) || 0);
      if (amt <= 0) continue;

      const method = p.method || p.payment_method || p.paymentMethod || 'CASH';
      const received = p.receivedAmount ? Number(p.receivedAmount) : (p.received_amount ? Number(p.received_amount) : (p.amountTendered ? Number(p.amountTendered) : amt));
      const change = Math.max(0, received - amt);
      const reference = p.reference || p.reference_number || p.upiRef || p.transaction_reference || null;

      run(`
        INSERT INTO payments (
          bill_id, payment_method, amount, received_amount, change_amount,
          transaction_reference, notes, cashier_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `, [
        billId, method, amt, received, change,
        reference, p.notes || null, cashierId
      ]);

      totalPaidNow += amt;
    }

    // Single source of truth: Ensure bill.grand_total is accurate and never 0 when payment was collected
    let grandTotal = bill.grand_total;
    let subtotal = bill.subtotal;
    let taxableAmount = bill.taxable_amount;
    let cgstAmount = bill.cgst_amount;
    let sgstAmount = bill.sgst_amount;

    if ((grandTotal === 0 || isNaN(grandTotal)) && totalPaidNow > 0) {
      grandTotal = totalPaidNow;
      subtotal = totalPaidNow;
      taxableAmount = roundCurrency(totalPaidNow / 1.18);
      cgstAmount = roundCurrency((totalPaidNow - taxableAmount) / 2);
      sgstAmount = roundCurrency((totalPaidNow - taxableAmount) / 2);

      // If bill has no items recorded, create a line item so invoices and reports are complete
      const existingItems = all('SELECT id FROM bill_items WHERE bill_id = ?', [billId]);
      if (existingItems.length === 0) {
        run(`
          INSERT INTO bill_items (
            bill_id, item_type, reference_id, name, quantity, unit_price,
            cost_price, discount_amount, taxable_amount, tax_rate, cgst_amount,
            sgst_amount, igst_amount, total_amount, kitchen_status
          ) VALUES (
            ?, 'ENTERTAINMENT', 1, 'Gaming & Entertainment Bill', 1, ?,
            0, 0, ?, 18.0, ?, ?, 0, ?, 'SERVED'
          )
        `, [billId, totalPaidNow, taxableAmount, cgstAmount, sgstAmount, totalPaidNow]);
      }
    }

    // Authoritative total paid from all payments on this bill
    const payRows = all('SELECT amount FROM payments WHERE bill_id = ?', [billId]);
    const authoritativeTotalPaid = roundCurrency(payRows.reduce((acc, p) => acc + Number(p.amount), 0));

    let newStatus = 'UNPAID';
    if (authoritativeTotalPaid >= grandTotal && grandTotal > 0) {
      newStatus = 'PAID';
    } else if (authoritativeTotalPaid > 0 && authoritativeTotalPaid < grandTotal) {
      newStatus = 'PARTIALLY_PAID';
    } else if (grandTotal === 0 && (payments.length > 0 || (bill.items && bill.items.length > 0))) {
      newStatus = 'PAID';
    } else if (authoritativeTotalPaid === 0) {
      newStatus = 'UNPAID';
    }

    const finalBillRec = get('SELECT * FROM bills WHERE id = ?', [billId]);
    run(`
      UPDATE bills
      SET subtotal = ?, additional_charges_total = ?, discount_total = ?, taxable_amount = ?,
          cgst_amount = ?, sgst_amount = ?, grand_total = ?, paid_amount = ?, status = ?,
          cashier_id = COALESCE(?, cashier_id), updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `, [
      finalBillRec.subtotal, finalBillRec.additional_charges_total, finalBillRec.discount_total,
      finalBillRec.taxable_amount, finalBillRec.cgst_amount, finalBillRec.sgst_amount,
      finalBillRec.grand_total, authoritativeTotalPaid, newStatus, cashierId, billId
    ]);

    // Free associated table if dine-in
    if (newStatus === 'PAID' && bill.table_id) {
      run("UPDATE cafe_tables SET status = 'AVAILABLE', current_bill_id = NULL WHERE id = ?", [bill.table_id]);
    }


    // Award loyalty points & update customer stats if customer is linked
    if (newStatus === 'PAID' && bill.customer_id) {
      // 1. Fetch dynamic loyalty configuration from settings
      const settingsRows = all("SELECT key, value FROM settings WHERE category = 'LOYALTY'");
      const loyaltyConfig = {};
      for (const r of settingsRows) {
        loyaltyConfig[r.key] = r.value;
      }

      const earnEntRate = Number(loyaltyConfig.loyalty_earn_entertainment || 10);
      const earnCafeRate = Number(loyaltyConfig.loyalty_earn_cafe || 5);
      const earnMemRate = Number(loyaltyConfig.loyalty_earn_membership || 20);
      const earnDefaultRate = Number(loyaltyConfig.loyalty_earn_default || 1);
      const spendPerPointUnit = Number(loyaltyConfig.loyalty_spend_per_point_unit || 100);

      // Check for membership multiplier
      const activeMem = get(`
        SELECT m.loyalty_multiplier FROM customer_memberships cm
        JOIN memberships m ON cm.membership_id = m.id
        WHERE cm.customer_id = ? AND cm.status = 'ACTIVE'
        LIMIT 1
      `, [bill.customer_id]);
      const multiplier = activeMem ? Number(activeMem.loyalty_multiplier) : 1.0;

      // Group bill items by category
      const billItems = all('SELECT * FROM bill_items WHERE bill_id = ?', [billId]);
      let entTotal = 0;
      let cafeTotal = 0;
      let memTotal = 0;
      let otherTotal = 0;
      let pointsRedeemedOnBill = 0;

      for (const it of billItems) {
        const itemSpend = it.quantity * it.unit_price;
        if (it.item_type === 'ENTERTAINMENT' || it.item_type === 'ADDON') {
          entTotal += itemSpend;
        } else if (it.item_type === 'CAFE') {
          cafeTotal += itemSpend;
        } else if (it.item_type === 'MEMBERSHIP') {
          memTotal += itemSpend;
        } else if (it.item_type === 'DISCOUNT') {
          if (it.name && it.name.toLowerCase().includes('loyalty') && it.reference_id) {
            pointsRedeemedOnBill += Number(it.reference_id);
          }
        } else {
          otherTotal += itemSpend;
        }
      }

      // Calculate points earned per category
      const entPoints = (entTotal / spendPerPointUnit) * earnEntRate;
      const cafePoints = (cafeTotal / spendPerPointUnit) * earnCafeRate;
      const memPoints = (memTotal / spendPerPointUnit) * earnMemRate;
      const otherPoints = (otherTotal / spendPerPointUnit) * earnDefaultRate;

      let totalEarned = (entPoints + cafePoints + memPoints + otherPoints) * multiplier;

      // Check for first visit bonus
      const custData = get('SELECT total_visits FROM customers WHERE id = ?', [bill.customer_id]);
      if (custData && custData.total_visits === 0 && Number(loyaltyConfig.loyalty_bonus_first_visit) > 0) {
        totalEarned += Number(loyaltyConfig.loyalty_bonus_first_visit);
      }

      const pointsToAward = Math.round(totalEarned);

      // Deduct redeemed points if any
      if (pointsRedeemedOnBill > 0) {
        const acc = get('SELECT * FROM loyalty_accounts WHERE customer_id = ?', [bill.customer_id]);
        const curBal = acc ? acc.points_balance : 0;
        const newBal = Math.max(0, curBal - pointsRedeemedOnBill);

        if (acc) {
          run(`
            UPDATE loyalty_accounts
            SET points_balance = ?, lifetime_points_redeemed = lifetime_points_redeemed + ?, updated_at = CURRENT_TIMESTAMP
            WHERE customer_id = ?
          `, [newBal, pointsRedeemedOnBill, bill.customer_id]);
        }
        run(`
          INSERT INTO loyalty_transactions (
            customer_id, bill_id, type, points, balance_after, reason, created_by
          ) VALUES (?, ?, 'REDEEMED', ?, ?, 'Redeemed on Invoice ' || ?, ?)
        `, [bill.customer_id, billId, -pointsRedeemedOnBill, newBal, bill.invoice_number, cashierId]);
      }

      // Add earned points
      if (pointsToAward > 0) {
        const acc = get('SELECT * FROM loyalty_accounts WHERE customer_id = ?', [bill.customer_id]);
        const curBal = acc ? acc.points_balance : 0;
        const newBal = curBal + pointsToAward;

        if (acc) {
          run(`
            UPDATE loyalty_accounts
            SET points_balance = ?, lifetime_points_earned = lifetime_points_earned + ?, updated_at = CURRENT_TIMESTAMP
            WHERE customer_id = ?
          `, [newBal, pointsToAward, bill.customer_id]);
        } else {
          run(`
            INSERT INTO loyalty_accounts (customer_id, points_balance, lifetime_points_earned, lifetime_points_redeemed)
            VALUES (?, ?, ?, 0)
          `, [bill.customer_id, newBal, pointsToAward]);
        }

        run(`
          INSERT INTO loyalty_transactions (
            customer_id, bill_id, type, points, balance_after, reason, created_by
          ) VALUES (?, ?, 'EARNED', ?, ?, 'Points earned on Invoice ' || ?, ?)
        `, [bill.customer_id, billId, pointsToAward, newBal, bill.invoice_number, cashierId]);
      }

      // Update customer total visits and lifetime spend strictly based on eligible spend (Gaming + Cafe, excluding membership fees)
      const customerBreakdown = computeCustomerSpendingBreakdown(bill.customer_id);
      const eligibleSpendTotal = customerBreakdown ? customerBreakdown.eligibleLifetimeSpend : (entTotal + cafeTotal);

      run(`
        UPDATE customers
        SET total_visits = total_visits + 1,
            lifetime_spend = ?,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `, [eligibleSpendTotal, bill.customer_id]);
    }

    // Deduct Cafe Product inventory for items on this bill
    const billItems = all("SELECT * FROM bill_items WHERE bill_id = ? AND item_type = 'CAFE'", [billId]);
    for (const item of billItems) {
      if (item.reference_id) {
        const prod = get('SELECT track_inventory FROM products WHERE id = ?', [item.reference_id]);
        if (prod && prod.track_inventory) {
          const inv = get('SELECT current_stock FROM inventory WHERE product_id = ?', [item.reference_id]);
          if (inv) {
            const newStock = Math.max(0, inv.current_stock - item.quantity);
            run('UPDATE inventory SET current_stock = ?, updated_at = CURRENT_TIMESTAMP WHERE product_id = ?', [newStock, item.reference_id]);
            run(`
              INSERT INTO stock_transactions (
                product_id, transaction_type, quantity, previous_stock, new_stock, reason, authorized_by
              ) VALUES (?, 'SALE', ?, ?, ?, 'Billed on ' || ?, ?)
            `, [item.reference_id, -item.quantity, inv.current_stock, newStock, bill.invoice_number, cashierId]);
          }
        }
      }
    }

    // Deduct Merchandise inventory for items on this bill
    const merchItems = all("SELECT * FROM bill_items WHERE bill_id = ? AND (variant_name = 'MERCHANDISE' OR item_type = 'MERCHANDISE')", [billId]);
    for (const item of merchItems) {
      if (item.reference_id) {
        const mProd = get('SELECT track_inventory, current_stock FROM merchandise_products WHERE id = ?', [item.reference_id]);
        if (mProd && mProd.track_inventory) {
          const newStock = Math.max(0, (mProd.current_stock || 0) - item.quantity);
          run('UPDATE merchandise_products SET current_stock = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [newStock, item.reference_id]);
          run(`
            INSERT INTO stock_transactions (
              product_id, transaction_type, quantity, previous_stock, new_stock, reason, authorized_by
            ) VALUES (?, 'SALE', ?, ?, ?, 'Merchandise Billed on ' || ?, ?)
          `, [item.reference_id, -item.quantity, mProd.current_stock, newStock, bill.invoice_number, cashierId]);
        }
      }
    }

    recordAudit({
      userId: cashierId,
      action: 'PAYMENT_RECEIVED',
      entityType: 'BILL',
      entityId: billId,
      newValues: { paidAmount: authoritativeTotalPaid, status: newStatus }
    });

    forceSave();

    // Event-driven Cloud Synchronization: Upload completed transaction upon settlement
    if (newStatus === 'PAID') {
      try {
        enqueueOutbox('BILL', billId);

        // Enqueue updated customer profile / loyalty balances
        const finalCustId = bill.customer_id || customerId;
        if (finalCustId) {
          enqueueOutbox('CUSTOMER', finalCustId);
        }

        // Enqueue completed entertainment sessions linked to this bill
        const linkedSessions = all('SELECT id FROM entertainment_sessions WHERE bill_id = ?', [billId]);
        for (const s of linkedSessions) {
          enqueueOutbox('SESSION', s.id);
        }
      } catch (syncErr) {
        console.warn('[OUTBOX] Error enqueuing settled transaction:', syncErr.message);
      }
    }

    return getBillById(billId);
  });
}

function voidBill(billId, reason, voidedBy = null) {
  return transaction(() => {
    const bill = get('SELECT * FROM bills WHERE id = ?', [billId]);
    if (!bill) throw new Error('Bill not found.');
    if (bill.status === 'VOID') throw new Error('Bill is already voided.');

    run(`
      UPDATE bills
      SET status = 'VOID', void_reason = ?, voided_by = ?, voided_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `, [reason, voidedBy, billId]);

    // Cancel any open KDS kitchen items belonging to the voided bill
    run(`
      UPDATE bill_items
      SET kitchen_status = 'CANCELLED'
      WHERE bill_id = ? AND item_type = 'CAFE' AND kitchen_status IN ('NEW', 'WAITING', 'PREPARING', 'READY')
    `, [billId]);

    // Free associated table if any
    if (bill.table_id) {
      run("UPDATE cafe_tables SET status = 'AVAILABLE', current_bill_id = NULL WHERE id = ?", [bill.table_id]);
    }

    recordAudit({
      userId: voidedBy,
      action: 'VOID_BILL',
      entityType: 'BILL',
      entityId: billId,
      oldValues: { status: bill.status, grandTotal: bill.grand_total },
      newValues: { status: 'VOID', voidReason: reason },
      reason
    });

    forceSave();
    try {
      enqueueOutbox('BILL', billId);
    } catch (e) {}

    return getBillById(billId);
  });
}

function processRefund(billId, { refundType = 'FULL', amount, reason, authorizedBy }) {
  return transaction(() => {
    const bill = get('SELECT * FROM bills WHERE id = ?', [billId]);
    if (!bill) throw new Error('Bill not found.');
    if (bill.status !== 'PAID') throw new Error('Can only refund fully paid bills.');

    const refundAmt = roundCurrency(Number(amount));
    if (refundAmt <= 0 || refundAmt > bill.paid_amount) {
      throw new Error(`Invalid refund amount. Must be between ₹1 and ₹${bill.paid_amount}.`);
    }

    run(`
      INSERT INTO refunds (bill_id, refund_type, amount, reason, authorized_by)
      VALUES (?, ?, ?, ?, ?)
    `, [billId, refundType, refundAmt, reason, authorizedBy]);

    const newStatus = refundAmt === bill.paid_amount ? 'REFUNDED' : 'PARTIALLY_REFUNDED';
    run('UPDATE bills SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [newStatus, billId]);

    recordAudit({
      userId: authorizedBy,
      action: 'PROCESS_REFUND',
      entityType: 'BILL',
      entityId: billId,
      newValues: { refundType, amount: refundAmt, newStatus },
      reason
    });

    forceSave();
    try {
      enqueueOutbox('BILL', billId);
    } catch (e) {}

    return getBillById(billId);
  });
}

function mergeBills(targetBillId, sourceBillId, userId = null) {
  return transaction(() => {
    const target = get('SELECT * FROM bills WHERE id = ?', [targetBillId]);
    const source = get('SELECT * FROM bills WHERE id = ?', [sourceBillId]);

    if (!target || !source) throw new Error('Target or source bill not found.');
    if (target.status === 'PAID' || source.status === 'PAID') throw new Error('Cannot merge finalized paid bills.');

    // Move source bill items to target bill
    run('UPDATE bill_items SET bill_id = ? WHERE bill_id = ?', [targetBillId, sourceBillId]);

    // Mark source bill as VOID with reason
    run(`
      UPDATE bills
      SET status = 'VOID', void_reason = 'Merged into Bill #' || ?, voided_by = ?, voided_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `, [target.invoice_number, userId, sourceBillId]);

    recalculateBill(targetBillId);

    recordAudit({
      userId,
      action: 'MERGE_BILLS',
      entityType: 'BILL',
      entityId: targetBillId,
      reason: `Merged items from source bill #${source.invoice_number}`
    });

    forceSave();
    return getBillById(targetBillId);
  });
}

function updateBillOrderNumber(billId, orderNumber) {
  return transaction(() => {
    const bill = get('SELECT * FROM bills WHERE id = ?', [billId]);
    if (!bill) throw new Error('Bill not found.');
    if (bill.status === 'PAID' || bill.status === 'VOID') {
      throw new Error(`Cannot modify order number on finalized bill with status ${bill.status}.`);
    }

    const validatedNumber = assignFinalOrderNumber(orderNumber, billId);
    run('UPDATE bills SET order_number = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [validatedNumber, billId]);
    forceSave();
    return getBillById(billId);
  });
}

function removeItemFromBill(billId, itemId) {
  return transaction(() => {
    const bill = get('SELECT * FROM bills WHERE id = ?', [billId]);
    if (!bill) throw new Error('Bill not found.');
    if (bill.status === 'PAID' || bill.status === 'VOID') {
      throw new Error(`Cannot remove items from bill with status ${bill.status}.`);
    }

    const item = get('SELECT * FROM bill_items WHERE id = ? AND bill_id = ?', [itemId, billId]);
    if (item && item.item_type === 'ENTERTAINMENT' && item.reference_id) {
      run('UPDATE entertainment_sessions SET bill_id = NULL WHERE id = ?', [item.reference_id]);
    }

    run('DELETE FROM bill_items WHERE id = ? AND bill_id = ?', [itemId, billId]);
    recalculateBill(billId);
    forceSave();
    return getBillById(billId);
  });
}

function updateItemQuantity(billId, itemId, quantity) {
  return transaction(() => {
    const bill = get('SELECT * FROM bills WHERE id = ?', [billId]);
    if (!bill) throw new Error('Bill not found.');
    if (bill.status === 'PAID' || bill.status === 'VOID') {
      throw new Error(`Cannot modify items on bill with status ${bill.status}.`);
    }

    const item = get('SELECT * FROM bill_items WHERE id = ? AND bill_id = ?', [itemId, billId]);
    if (!item) throw new Error('Bill item not found.');

    const newQty = Number(quantity);
    if (isNaN(newQty) || newQty <= 0) {
      return removeItemFromBill(billId, itemId);
    }

    const unitPrice = Number(item.unit_price) || 0;
    const gross = unitPrice * newQty;
    const discount = Number(item.discount_amount) || 0;
    const taxable = Math.max(0, gross - discount);
    const taxRate = Number(item.tax_rate) || 0;
    const totalGst = roundCurrency((taxable * taxRate) / 100);
    const cgst = roundCurrency(totalGst / 2);
    const sgst = roundCurrency(totalGst / 2);
    const totalAmount = roundCurrency(taxable + totalGst);

    run(`
      UPDATE bill_items
      SET quantity = ?,
          taxable_amount = ?,
          cgst_amount = ?,
          sgst_amount = ?,
          total_amount = ?
      WHERE id = ? AND bill_id = ?
    `, [newQty, taxable, cgst, sgst, totalAmount, itemId, billId]);

    recalculateBill(billId);
    forceSave();
    return getBillById(billId);
  });
}

function getOpenBills(businessDayId = undefined, filterType = undefined) {
  let sql = `
    SELECT b.*, c.name as customer_name, c.phone as customer_phone,
           m.name as membership_name,
           (SELECT COUNT(*) FROM bill_items WHERE bill_id = b.id) as items_count,
           (SELECT COUNT(*) FROM entertainment_sessions WHERE bill_id = b.id AND status IN ('RUNNING', 'PAUSED')) as active_sessions_count
    FROM bills b
    LEFT JOIN customers c ON b.customer_id = c.id
    LEFT JOIN customer_memberships cm ON c.id = cm.customer_id AND cm.status = 'ACTIVE' AND cm.expiry_date >= date('now')
    LEFT JOIN memberships m ON cm.membership_id = m.id
    WHERE b.status IN ('UNPAID', 'PARTIALLY_PAID')
  `;
  const params = [];

  if (businessDayId !== undefined && businessDayId !== null) {
    sql += ' AND b.business_day_id = ?';
    params.push(businessDayId);
  }

  sql += ' ORDER BY b.updated_at DESC, b.id DESC';
  const openBills = all(sql, params);

  const enhancedBills = openBills.map(b => {
    const rawItems = all('SELECT * FROM bill_items WHERE bill_id = ? ORDER BY id ASC', [b.id]);
    const items = rawItems.map(it => {
      let mods = [];
      if (typeof it.modifiers_json === 'string') {
        try { mods = JSON.parse(it.modifiers_json); } catch (e) { mods = []; }
      }
      return {
        ...it,
        modifiers: mods
      };
    });

    const sessions = all(`
      SELECT es.*, s.name as station_name, s.code as station_code, s.status as station_status,
             sv.name as service_name, sv.short_name as service_short_name,
             sv.icon as service_icon, sv.color as service_color
      FROM entertainment_sessions es
      JOIN stations s ON es.station_id = s.id
      JOIN services sv ON es.service_id = sv.id
      WHERE es.bill_id = ?
      ORDER BY es.id ASC
    `, [b.id]);

    const runningSessionsCount = sessions.filter(s => s.status === 'RUNNING' || s.status === 'PAUSED').length;
    const completedSessionsCount = sessions.filter(s => s.status === 'COMPLETED').length;
    const totalServicesCount = sessions.length;

    let detectedType = 'ENTERTAINMENT';
    const hasEntertainment = (b.active_sessions_count > 0) || items.some(it => it.item_type === 'ENTERTAINMENT');
    const hasMerch = items.some(it => it.variant_name === 'MERCHANDISE' || it.item_type === 'MERCHANDISE') || (b.notes && b.notes.includes('Merchandise'));
    const hasCafe = items.some(it => it.item_type === 'CAFE') || (b.bill_type === 'CAFE');

    if (b.bill_type === 'CAFE' || (hasCafe && !hasEntertainment && !hasMerch)) {
      detectedType = 'CAFE';
    } else if (hasMerch && !hasEntertainment && !hasCafe) {
      detectedType = 'MERCHANDISE';
    } else if (b.bill_type === 'ENTERTAINMENT' || hasEntertainment) {
      detectedType = 'ENTERTAINMENT';
    } else if (hasCafe) {
      detectedType = 'CAFE';
    } else if (hasMerch) {
      detectedType = 'MERCHANDISE';
    } else {
      detectedType = b.bill_type || 'ENTERTAINMENT';
    }

    let itemsSummary = '';
    if (items.length > 0) {
      itemsSummary = items.map(it => `${it.name} × ${it.quantity}`).join(', ');
    } else {
      itemsSummary = detectedType === 'ENTERTAINMENT' ? 'Entertainment Session' : (detectedType === 'CAFE' ? 'Cafe Order' : 'Merchandise Order');
    }

    return {
      ...b,
      order_number: normalizeOrderNumber(b.order_number || ('VW-' + String(b.id).padStart(3, '0'))),
      orderType: detectedType,
      itemsSummary,
      items,
      sessions,
      runningSessionsCount,
      completedSessionsCount,
      totalServicesCount
    };
  });

  if (filterType && filterType !== 'ALL') {
    return enhancedBills.filter(b => b.orderType === filterType || b.bill_type === filterType);
  }

  return enhancedBills;
}

function updateBillCustomer(billId, customerId) {
  const bId = Number(billId);
  const bill = get('SELECT * FROM bills WHERE id = ?', [bId]);
  if (!bill) throw new Error('Bill not found.');
  if (bill.status === 'VOID') throw new Error('Cannot modify a void bill.');
  const parsedId = customerId ? Number(customerId) : null;
  run('UPDATE bills SET customer_id = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [parsedId, bId]);
  forceSave();
  return getBillById(bId);
}

module.exports = {
  formatInvoiceNumber,
  generateInvoiceNumber,
  createOpenBill,
  addItemToBill,
  getBillById,
  getOpenBills,
  recalculateBill,
  processPayment,
  voidBill,
  processRefund,
  mergeBills,
  updateBillOrderNumber,
  updateBillCustomer,
  removeItemFromBill,
  updateItemQuantity,
  computeBillSpendingBreakdown,
  computeCustomerSpendingBreakdown
};

