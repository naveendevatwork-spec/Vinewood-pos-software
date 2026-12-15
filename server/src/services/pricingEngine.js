const { all, get, roundCurrency } = require('../db/database');

/**
 * Universal Precision Pricing Engine for VINEWOOD
 * Supports:
 * - Exact per-second decimal calculations
 * - Proportional vs Fixed Block billing modes
 * - Day-wise rate overrides (Mon-Sun)
 * - Flexible billing intervals (Seconds, Minutes, Hours)
 * - Grace periods
 * - Happy hour rules (percentage, fixed price)
 * - Membership benefits (free hours, discounts)
 * - Custom accessories with diverse pricing types
 * - Configurable rounding (Exact, nearest second, nearest min, nearest 0.50, nearest 1.00)
 */
function calculateSessionPrice({
  serviceId,
  stationId,
  startTime,
  endTime,
  durationMinutes = null,
  pauseTotalSeconds = 0,
  isPauseBilled = false,
  customerId = null,
  useMembershipBenefit = false,
  addons = [],
  evaluationDate = new Date()
}) {
  const service = get('SELECT * FROM services WHERE id = ?', [serviceId]);
  if (!service) throw new Error(`Service not found for ID: ${serviceId}`);

  let station = null;
  if (stationId) {
    station = get('SELECT * FROM stations WHERE id = ?', [stationId]);
  }

  // 1. Calculate Durations
  const start = startTime ? new Date(startTime) : new Date();
  const end = endTime ? new Date(endTime) : (durationMinutes !== null ? new Date(start.getTime() + durationMinutes * 60000) : new Date());

  let totalElapsedSeconds = Math.max(0, Math.floor((end.getTime() - start.getTime()) / 1000));
  if (durationMinutes !== null) {
    totalElapsedSeconds = durationMinutes * 60;
  }

  // Active elapsed seconds excluding pause
  const activeElapsedSeconds = Math.max(0, totalElapsedSeconds - pauseTotalSeconds);

  // Exclude free pause time: if pause is not explicitly billed, pause time is not billable
  let billableSeconds = totalElapsedSeconds;
  if (!isPauseBilled) {
    billableSeconds = activeElapsedSeconds;
  }

  const totalDurationMins = Math.ceil(activeElapsedSeconds / 60);
  const pausedMins = Math.ceil(pauseTotalSeconds / 60);
  let billableMins = Math.ceil(billableSeconds / 60);

  const appliedRules = [];

  // 2. Day-of-week & Day-wise Pricing
  const daysShort = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const daysFull = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const dayIndex = start.getDay();
  const dayNameShort = daysShort[dayIndex];
  const dayNameFull = daysFull[dayIndex];
  const timeStr = start.toTimeString().substring(0, 5);

  let activeBasePrice = service.base_price;

  if (service.day_wise_pricing_json) {
    try {
      const dayRates = JSON.parse(service.day_wise_pricing_json);
      if (Array.isArray(dayRates)) {
        const matchingDay = dayRates.find(d => 
          d.day === dayNameFull || d.day === dayNameShort || d.day_of_week === dayNameShort || d.day_of_week === dayNameFull
        );
        if (matchingDay && matchingDay.price !== undefined && matchingDay.price !== null && matchingDay.price !== '') {
          activeBasePrice = Number(matchingDay.price);
          appliedRules.push(`Day-wise Rate (${dayNameFull}): ₹${activeBasePrice}`);
        }
      }
    } catch (e) {}
  }

  // 3. Holiday Calendar
  const evalDateStr = start.toISOString().split('T')[0];
  const holiday = get('SELECT * FROM holidays_calendar WHERE event_date = ? AND is_active = 1', [evalDateStr]);
  let rateMultiplier = 1.0;
  if (holiday) {
    rateMultiplier = holiday.multiplier || 1.2;
    appliedRules.push(`Holiday: ${holiday.name} (${holiday.multiplier}x rate)`);
  }

  // 4. Happy Hour Rules
  const happyHours = all(`
    SELECT * FROM happy_hours
    WHERE is_active = 1
      AND (service_id IS NULL OR service_id = ?)
      AND days_of_week LIKE '%' || ? || '%'
      AND start_time <= ? AND end_time >= ?
    ORDER BY priority DESC
  `, [serviceId, dayNameShort, timeStr, timeStr]);

  let happyHourDiscountPct = 0.0;
  let happyHourFixedPrice = null;

  if (happyHours.length > 0) {
    const hh = happyHours[0];
    if (hh.discount_type === 'PERCENTAGE') {
      happyHourDiscountPct = hh.discount_value;
      appliedRules.push(`Happy Hour: ${hh.name} (${hh.discount_value}% OFF)`);
    } else if (hh.discount_type === 'FIXED_PRICE') {
      happyHourFixedPrice = hh.discount_value;
      appliedRules.push(`Happy Hour: ${hh.name} (Special Rate: ₹${hh.discount_value})`);
    }
  }

  // 5. Membership & Free Hours Benefit
  let customerMembership = null;
  let freeMinutesAvailable = 0;
  let freeMinutesUsed = 0;
  let memberDiscountPct = 0.0;

  if (customerId) {
    customerMembership = get(`
      SELECT cm.*, m.name as plan_name, m.discount_percentage, m.cafe_discount_percentage, m.loyalty_multiplier
      FROM customer_memberships cm
      JOIN memberships m ON cm.membership_id = m.id
      WHERE cm.customer_id = ? AND cm.status = 'ACTIVE' AND cm.expiry_date >= date('now')
      ORDER BY cm.id DESC LIMIT 1
    `, [customerId]);

    if (customerMembership) {
      memberDiscountPct = customerMembership.discount_percentage || 0.0;
      appliedRules.push(`Member Plan: ${customerMembership.plan_name} (${memberDiscountPct}% Discount)`);

      const lastLedger = get(`
        SELECT hours_remaining FROM membership_benefit_ledger
        WHERE customer_membership_id = ? AND service_id = ?
        ORDER BY id DESC LIMIT 1
      `, [customerMembership.id, serviceId]);

      if (lastLedger && lastLedger.hours_remaining > 0) {
        freeMinutesAvailable = Math.floor(lastLedger.hours_remaining * 60);
      }
    }
  }

  if (useMembershipBenefit && freeMinutesAvailable > 0) {
    freeMinutesUsed = Math.min(billableMins, freeMinutesAvailable);
    billableMins = Math.max(0, billableMins - freeMinutesUsed);
    billableSeconds = Math.max(0, billableSeconds - (freeMinutesUsed * 60));
    appliedRules.push(`Membership Benefit: ${freeMinutesUsed} mins applied (${(freeMinutesAvailable - freeMinutesUsed) / 60} hrs remaining)`);
  }

  // 6. Bonus Rules Calculation
  let bonusMinutesEarned = 0;
  if (service.bonus_rules_json) {
    try {
      const bonusRules = JSON.parse(service.bonus_rules_json);
      if (Array.isArray(bonusRules)) {
        for (const rule of bonusRules) {
          if (rule.min_duration && totalDurationMins >= Number(rule.min_duration)) {
            bonusMinutesEarned = Math.max(bonusMinutesEarned, Number(rule.bonus_mins || 0));
          }
        }
        if (bonusMinutesEarned > 0) {
          appliedRules.push(`Bonus Reward: +${bonusMinutesEarned} bonus minutes awarded!`);
        }
      }
    } catch (e) {}
  }

  // 7. Base Pricing Engine
  const basePrice = (happyHourFixedPrice !== null) ? happyHourFixedPrice : (activeBasePrice * rateMultiplier);
  const baseDurationMins = service.base_duration_mins || 60;
  const baseDurationSeconds = baseDurationMins * 60;
  const gracePeriodMins = service.grace_period_mins || 0;
  const gracePeriodSeconds = gracePeriodMins * 60;
  const pricingMode = service.pricing_mode || 'PROPORTIONAL';
  const roundingMethod = service.rounding_method || 'ROUND_UP';
  const billingIncrement = service.billing_increment_mins || 15;

  let baseCharge = 0.0;

  if (billableSeconds <= 0) {
    baseCharge = 0.0;
  } else if (service.billing_model === 'FIXED_SESSION' || pricingMode === 'FIXED_BLOCK') {
    // FIXED BLOCK BILLING:
    // Charge according to configured billing blocks rather than increasing proportionally every second.
    // e.g. First 10-minute block: ₹50. The charge remains ₹50 throughout the first block (+ grace period).
    // The next block is charged only when the next billable block begins.
    const firstBlockDurationMins = baseDurationMins;
    const firstBlockSeconds = firstBlockDurationMins * 60;
    const addlBlockDurationMins = service.additional_block_duration_mins ? Number(service.additional_block_duration_mins) : firstBlockDurationMins;
    const addlBlockPrice = (service.additional_block_price !== null && service.additional_block_price !== undefined && service.additional_block_price !== '') ? Number(service.additional_block_price) : basePrice;
    const addlBlockSeconds = addlBlockDurationMins * 60;

    if (billableSeconds <= (firstBlockSeconds + gracePeriodSeconds)) {
      baseCharge = basePrice;
      appliedRules.push(`Fixed Block Pricing: Block 1 (up to ${firstBlockDurationMins}m) = ₹${basePrice}`);
    } else {
      const extraSeconds = billableSeconds - firstBlockSeconds;
      const extraBlocks = Math.max(1, Math.ceil(extraSeconds / addlBlockSeconds));
      baseCharge = basePrice + (extraBlocks * addlBlockPrice);
      appliedRules.push(`Fixed Block Pricing: Block 1 (₹${basePrice}) + ${extraBlocks} add'l block(s) × ₹${addlBlockPrice} = ₹${baseCharge}`);
    }
  } else {
    // PROPORTIONAL / INCREMENTAL BILLING ENGINE
    if (billableSeconds <= (baseDurationSeconds + gracePeriodSeconds)) {
      if (billableMins === baseDurationMins) {
        baseCharge = basePrice;
      } else if (billableSeconds < baseDurationSeconds) {
        // Under base duration -> pure per-second proportional usage
        const ratePerSecond = basePrice / baseDurationSeconds;
        baseCharge = billableSeconds * ratePerSecond;
      } else {
        // Within grace period after base duration
        baseCharge = basePrice;
      }
    } else {
      // Overtime beyond base duration + grace period
      baseCharge = basePrice;
      const extraMinutes = billableMins - baseDurationMins;
      const extraHourlyRate = service.overtime_rate ? (service.overtime_rate * rateMultiplier) : basePrice;
      const ratePerMin = extraHourlyRate / baseDurationMins;

      let billableExtraMins = extraMinutes;
      if (billingIncrement > 1) {
        if (roundingMethod === 'ROUND_DOWN') {
          billableExtraMins = Math.floor(extraMinutes / billingIncrement) * billingIncrement;
        } else if (roundingMethod === 'ROUND_NEAREST' || roundingMethod === 'NEAREST_ONE') {
          billableExtraMins = Math.round(extraMinutes / billingIncrement) * billingIncrement;
        } else {
          billableExtraMins = Math.ceil(extraMinutes / billingIncrement) * billingIncrement;
        }
      }

      baseCharge += (billableExtraMins * ratePerMin);
    }
  }

  // Apply configured Precision Rounding rule consistently
  switch (roundingMethod) {
    case 'ROUND_UP':
      baseCharge = Math.ceil(baseCharge);
      break;
    case 'ROUND_DOWN':
      baseCharge = Math.floor(baseCharge);
      break;
    case 'ROUND_NEAREST':
    case 'NEAREST_ONE':
      baseCharge = Math.round(baseCharge);
      break;
    case 'NEAREST_HALF':
      baseCharge = Math.round(baseCharge * 2) / 2;
      break;
    case 'EXACT':
    default:
      baseCharge = Math.round(baseCharge * 100) / 100;
      break;
  }

  // 7b. Optional Minimum Charge Floor (Independent per service)
  // The minimum charge is a FLOOR (not an additive fee): MAX(calculated base charge, minimum charge)
  const isMinChargeEnabled = Boolean(service.min_charge_enabled);
  const minChargeLimit = Number(service.min_charge) || 0;
  const rawBaseCharge = roundCurrency(baseCharge);
  let minChargeApplied = false;

  if (isMinChargeEnabled && minChargeLimit > 0 && billableSeconds > gracePeriodSeconds) {
    if (baseCharge < minChargeLimit) {
      baseCharge = minChargeLimit;
      minChargeApplied = true;
      appliedRules.push(`Minimum charge floor applied: ₹${minChargeLimit} (Calculated: ₹${rawBaseCharge})`);
    } else {
      appliedRules.push(`Minimum charge evaluated: ₹${minChargeLimit} (Actual charge ₹${rawBaseCharge} >= floor)`);
    }
  }

  // 8. Custom Accessories Calculation
  let addonsCharge = 0.0;
  const itemizedAddons = [];

  for (const item of addons) {
    const addonRecord = get('SELECT * FROM service_addons WHERE id = ?', [item.addonId || item.id]);
    if (addonRecord && addonRecord.is_active) {
      const qty = Number(item.quantity || item.qty || 1);
      let itemCost = 0.0;

      if (addonRecord.pricing_type === 'PER_HOUR') {
        const hoursCharged = Math.max(1, Math.ceil(totalDurationMins / 60));
        itemCost = addonRecord.price * qty * hoursCharged;
      } else if (addonRecord.pricing_type === 'PER_30_MIN') {
        const halfHours = Math.max(1, Math.ceil(totalDurationMins / 30));
        itemCost = addonRecord.price * qty * halfHours;
      } else if (addonRecord.pricing_type === 'PER_MINUTE') {
        itemCost = (addonRecord.price / 60) * billableMins * qty;
      } else {
        itemCost = addonRecord.price * qty;
      }

      addonsCharge += itemCost;
      itemizedAddons.push({
        id: addonRecord.id,
        name: addonRecord.name,
        qty,
        pricingType: addonRecord.pricing_type,
        unitPrice: addonRecord.price,
        totalPrice: roundCurrency(itemCost)
      });
    }
  }

  // 9. Discounts
  let discountAmount = 0.0;
  if (happyHourDiscountPct > 0) {
    discountAmount += (baseCharge * happyHourDiscountPct) / 100;
  }
  if (memberDiscountPct > 0) {
    discountAmount += (baseCharge * memberDiscountPct) / 100;
  }

  discountAmount = Math.min(discountAmount, baseCharge);
  const discountedBaseCharge = Math.max(0, baseCharge - discountAmount);

  // 10. GST / Taxes - Check authoritative statutory setting
  const gstRow = get('SELECT gst_enabled FROM gst_settings WHERE is_active = 1 LIMIT 1');
  const isGstEnabled = (gstRow && gstRow.gst_enabled !== undefined && gstRow.gst_enabled !== null) ? Boolean(Number(gstRow.gst_enabled) === 1) : false;
  const gstRate = isGstEnabled ? (service.gst_rate !== undefined ? service.gst_rate : 18.0) : 0.0;
  const taxableAmount = roundCurrency(discountedBaseCharge + addonsCharge);
  const totalGst = isGstEnabled ? roundCurrency((taxableAmount * gstRate) / 100) : 0.0;
  const cgstAmount = isGstEnabled ? roundCurrency(totalGst / 2) : 0.0;
  const sgstAmount = isGstEnabled ? roundCurrency(totalGst / 2) : 0.0;
  const finalAmount = roundCurrency(taxableAmount + totalGst);

  return {
    serviceId: service.id,
    serviceName: service.name,
    stationName: station ? station.name : null,
    totalElapsedSeconds: activeElapsedSeconds,
    totalDurationMins,
    pausedMins,
    billableMins,
    billableSeconds,
    pricingMode,
    bonusMinutesEarned,
    freeMinutesUsed,
    freeMinutesRemaining: Math.max(0, freeMinutesAvailable - freeMinutesUsed),
    rawBaseCharge: roundCurrency(rawBaseCharge),
    baseCharge: roundCurrency(baseCharge),
    minChargeEnabled: isMinChargeEnabled,
    minChargeAmount: minChargeLimit,
    minChargeApplied,
    discountAmount: roundCurrency(discountAmount),
    addonsCharge: roundCurrency(addonsCharge),
    itemizedAddons,
    taxableAmount,
    gstRate,
    cgstAmount,
    sgstAmount,
    finalAmount,
    appliedRules
  };
}

module.exports = { calculateSessionPrice };
