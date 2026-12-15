const { all, get, run, transaction, forceSave, roundCurrency } = require('../db/database');
const { calculateSessionPrice } = require('./pricingEngine');
const { recordAudit } = require('../middleware/audit');
const { createOpenBill, addItemToBill, getBillById } = require('./billingService');
const { enqueueOutbox } = require('./cloudSyncEngine');

function getLiveSessions() {
  const sessions = all(`
    SELECT es.*, s.name as station_name, s.code as station_code, s.status as station_status,
           sv.name as service_name, sv.short_name as service_short_name,
           sv.icon as service_icon, sv.color as service_color,
           COALESCE(c.name, cb.name) as customer_name,
           COALESCE(c.phone, cb.phone) as customer_phone,
           m.name as membership_name,
           b.order_number as bill_order_number
    FROM entertainment_sessions es
    JOIN stations s ON es.station_id = s.id
    JOIN services sv ON es.service_id = sv.id
    LEFT JOIN customers c ON es.customer_id = c.id
    LEFT JOIN customer_memberships cm ON es.customer_membership_id = cm.id
    LEFT JOIN memberships m ON cm.membership_id = m.id
    LEFT JOIN bills b ON es.bill_id = b.id
    LEFT JOIN customers cb ON b.customer_id = cb.id
    WHERE es.status IN ('RUNNING', 'PAUSED')
    ORDER BY es.start_time DESC
  `);

  return sessions.map(session => {
    // Current server time calculation
    const now = new Date();
    let currentPauseSeconds = session.pause_total_seconds || 0;
    let evalEndTime = now;

    if (session.status === 'PAUSED') {
      // Freeze timer evaluation at the exact timestamp pause was triggered
      if (session.last_pause_start) {
        evalEndTime = new Date(session.last_pause_start);
        const unresumedPauseSecs = Math.max(0, Math.floor((now.getTime() - evalEndTime.getTime()) / 1000));
        currentPauseSeconds += unresumedPauseSecs;
      }
    }

    const priceCalc = calculateSessionPrice({
      serviceId: session.service_id,
      stationId: session.station_id,
      startTime: session.start_time,
      endTime: evalEndTime,
      pauseTotalSeconds: session.status === 'PAUSED' ? (session.pause_total_seconds || 0) : currentPauseSeconds,
      isPauseBilled: Boolean(session.is_pause_billed),
      customerId: session.customer_id,
      useMembershipBenefit: session.free_hours_used_mins > 0
    });

    const startMs = new Date(session.start_time).getTime();
    const ageHours = (now.getTime() - startMs) / (1000 * 3600);
    const isOrphaned = session.station_status === 'AVAILABLE' || ageHours > 12;
    let orphanReason = null;
    if (session.station_status === 'AVAILABLE') {
      orphanReason = `Station is AVAILABLE while session was left ${session.status}`;
    } else if (ageHours > 12) {
      orphanReason = `Session duration exceeds ${Math.floor(ageHours)} hours (interrupted/stale)`;
    }

    let attachedAddons = [];
    if (session.bill_id) {
      attachedAddons = all("SELECT id, name, quantity, unit_price, total_amount FROM bill_items WHERE bill_id = ? AND item_type IN ('ADDON', 'ACCESSORY') ORDER BY id ASC", [session.bill_id]);
    }

    return {
      ...session,
      liveElapsedSeconds: priceCalc.totalElapsedSeconds,
      liveDurationMins: priceCalc.totalDurationMins,
      liveBillableMins: priceCalc.billableMins,
      livePausedMins: Math.ceil(currentPauseSeconds / 60),
      currentBaseCharge: priceCalc.baseCharge,
      rawBaseCharge: priceCalc.rawBaseCharge,
      minChargeAmount: priceCalc.minChargeAmount,
      minChargeEnabled: priceCalc.minChargeEnabled,
      minChargeApplied: priceCalc.minChargeApplied,
      currentAddonsCharge: priceCalc.addonsCharge,
      currentDiscountAmount: priceCalc.discountAmount,
      currentTaxableAmount: priceCalc.taxableAmount,
      currentGstAmount: roundCurrency(priceCalc.cgstAmount + priceCalc.sgstAmount),
      currentRunningAmount: priceCalc.finalAmount,
      appliedRules: priceCalc.appliedRules,
      attachedAddons,
      isOrphaned,
      orphanReason,
      ageHours: roundCurrency(ageHours)
    };
  });
}

function startSession({
  stationId,
  serviceId,
  customerId = null,
  billId = null,
  useMembershipBenefit = false,
  addons = [],
  notes = '',
  userId = null,
  startTime = null
}) {
  return transaction(() => {
    // Check station availability
    const station = get('SELECT * FROM stations WHERE id = ?', [stationId]);
    if (!station) throw new Error('Station not found.');
    if (station.status !== 'AVAILABLE') {
      throw new Error(`Station ${station.name} is currently ${station.status}.`);
    }

    // Protection against two staff members starting timer on same station simultaneously
    const activeRunning = get("SELECT id FROM entertainment_sessions WHERE station_id = ? AND status IN ('RUNNING', 'PAUSED')", [stationId]);
    if (activeRunning) {
      throw new Error(`Station ${station.name} is already in use by session #${activeRunning.id}.`);
    }

    const service = get('SELECT * FROM services WHERE id = ?', [serviceId]);
    if (!service || !service.is_active) throw new Error('Service is not active or available.');

    // Associate with customer basket bill if provided
    let sessionBillId = billId ? Number(billId) : null;
    let targetBill = null;
    if (sessionBillId) {
      targetBill = get('SELECT id, status, customer_id FROM bills WHERE id = ?', [sessionBillId]);
      if (!targetBill || targetBill.status === 'PAID' || targetBill.status === 'VOID') {
        sessionBillId = null;
        targetBill = null;
      } else if (!customerId && targetBill.customer_id) {
        customerId = targetBill.customer_id;
      }
    }

    // Look for active membership if customerId provided or inherited from basket
    let customerMembershipId = null;
    let freeHoursUsedMins = 0;

    if (customerId) {
      const activeMem = get(`
        SELECT cm.id FROM customer_memberships cm
        WHERE cm.customer_id = ? AND cm.status = 'ACTIVE' AND cm.expiry_date >= date('now')
        ORDER BY cm.id DESC LIMIT 1
      `, [customerId]);

      if (activeMem) {
        customerMembershipId = activeMem.id;
        if (useMembershipBenefit) {
          freeHoursUsedMins = 1; // Flag indicating benefit intent
        }
      }
    }

    const sessionStartTime = startTime ? new Date(startTime).toISOString() : new Date().toISOString();
    const activeDay = get("SELECT id FROM business_days WHERE status = 'OPEN' ORDER BY id DESC LIMIT 1");
    const businessDayId = activeDay ? activeDay.id : null;

    // Create session record tied to sessionBillId
    const sessResult = run(`
      INSERT INTO entertainment_sessions (
        station_id, service_id, bill_id, customer_id, customer_membership_id,
        start_time, status, pause_total_seconds, free_hours_used_mins,
        notes, created_by, business_day_id
      ) VALUES (?, ?, ?, ?, ?, ?, 'RUNNING', 0, ?, ?, ?, ?)
    `, [stationId, serviceId, sessionBillId, customerId, customerMembershipId, sessionStartTime, freeHoursUsedMins, notes, userId, businessDayId]);

    const sessionId = sessResult.lastInsertRowid;

    // Update station status to RUNNING
    run("UPDATE stations SET status = 'RUNNING' WHERE id = ?", [stationId]);

    recordAudit({
      userId,
      action: 'START_SESSION',
      entityType: 'ENTERTAINMENT_SESSION',
      entityId: sessionId,
      newValues: { stationId, stationCode: station.code, serviceId, customerId, billId: sessionBillId },
      reason: `Started session for ${station.name}`
    });

    forceSave();
    try {
      enqueueOutbox('SESSION', sessionId);
      enqueueOutbox('STATION', stationId);
      // NOTE: Open bill/session is a temporary unpaid basket — strictly LOCAL-ONLY until payment.
    } catch (e) {}
    return { success: true, sessionId, billId: sessionBillId, stationName: station.name, startTime };
  });
}

function pauseSession(sessionId, reason = 'Customer requested pause', userId = null) {
  return transaction(() => {
    const session = get('SELECT * FROM entertainment_sessions WHERE id = ?', [sessionId]);
    if (!session) throw new Error('Session not found.');
    if (session.status !== 'RUNNING') throw new Error(`Cannot pause session with status ${session.status}.`);

    const now = new Date().toISOString();
    const pauseLogs = JSON.parse(session.pause_logs_json || '[]');
    pauseLogs.push({ pausedAt: now, reason, userId });

    run(`
      UPDATE entertainment_sessions
      SET status = 'PAUSED', last_pause_start = ?, pause_logs_json = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `, [now, JSON.stringify(pauseLogs), sessionId]);

    run("UPDATE stations SET status = 'PAUSED' WHERE id = ?", [session.station_id]);

    recordAudit({
      userId,
      action: 'PAUSE_SESSION',
      entityType: 'ENTERTAINMENT_SESSION',
      entityId: sessionId,
      reason
    });

    forceSave();
    try {
      enqueueOutbox('SESSION', sessionId);
    } catch (e) {}
    return { success: true, sessionId, status: 'PAUSED', pausedAt: now };
  });
}

function resumeSession(sessionId, userId = null) {
  return transaction(() => {
    const session = get('SELECT * FROM entertainment_sessions WHERE id = ?', [sessionId]);
    if (!session) throw new Error('Session not found.');
    if (session.status !== 'PAUSED') throw new Error('Session is not paused.');

    const now = new Date();
    const lastPause = session.last_pause_start ? new Date(session.last_pause_start) : now;
    const additionalPauseSeconds = Math.max(0, Math.floor((now.getTime() - lastPause.getTime()) / 1000));
    const totalPause = (session.pause_total_seconds || 0) + additionalPauseSeconds;

    const pauseLogs = JSON.parse(session.pause_logs_json || '[]');
    if (pauseLogs.length > 0) {
      pauseLogs[pauseLogs.length - 1].resumedAt = now.toISOString();
      pauseLogs[pauseLogs.length - 1].durationSeconds = additionalPauseSeconds;
    }

    run(`
      UPDATE entertainment_sessions
      SET status = 'RUNNING', last_pause_start = NULL, pause_total_seconds = ?, pause_logs_json = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `, [totalPause, JSON.stringify(pauseLogs), sessionId]);

    run("UPDATE stations SET status = 'RUNNING' WHERE id = ?", [session.station_id]);

    recordAudit({
      userId,
      action: 'RESUME_SESSION',
      entityType: 'ENTERTAINMENT_SESSION',
      entityId: sessionId,
      reason: `Resumed after ${Math.ceil(additionalPauseSeconds / 60)} mins`
    });

    forceSave();
    try {
      enqueueOutbox('SESSION', sessionId);
      enqueueOutbox('STATION', session.station_id);
    } catch (e) {}
    return { success: true, sessionId, status: 'RUNNING', totalPauseSeconds: totalPause };
  });
}

function transferStation(sessionId, newStationId, userId = null) {
  return transaction(() => {
    const session = get('SELECT * FROM entertainment_sessions WHERE id = ?', [sessionId]);
    if (!session) throw new Error('Session not found.');
    if (session.status !== 'RUNNING' && session.status !== 'PAUSED') {
      throw new Error('Can only transfer active sessions.');
    }

    const oldStationId = session.station_id;
    const oldStation = get('SELECT * FROM stations WHERE id = ?', [oldStationId]);
    const newStation = get('SELECT * FROM stations WHERE id = ?', [newStationId]);

    if (!newStation) throw new Error('Target station not found.');
    if (newStation.status !== 'AVAILABLE') throw new Error(`Target station ${newStation.name} is not available.`);

    // Update old station to AVAILABLE
    run("UPDATE stations SET status = 'AVAILABLE' WHERE id = ?", [oldStationId]);

    // Update session station
    run(`
      UPDATE entertainment_sessions
      SET station_id = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `, [newStationId, sessionId]);

    // Update new station status to match session status
    run("UPDATE stations SET status = ? WHERE id = ?", [session.status, newStationId]);

    recordAudit({
      userId,
      action: 'TRANSFER_STATION',
      entityType: 'ENTERTAINMENT_SESSION',
      entityId: sessionId,
      oldValues: { stationId: oldStationId, stationName: oldStation.name },
      newValues: { stationId: newStationId, stationName: newStation.name },
      reason: `Transferred session from ${oldStation.name} to ${newStation.name}`
    });

    forceSave();
    try {
      enqueueOutbox('SESSION', sessionId);
      enqueueOutbox('STATION', newStationId);
      enqueueOutbox('STATION', oldStationId);
    } catch (e) {}
    return { success: true, sessionId, oldStation: oldStation.name, newStation: newStation.name };
  });
}

function stopSession(sessionId, { addons = [], userId = null, billId = null, targetBillId = null }) {
  return transaction(() => {
    const session = get('SELECT * FROM entertainment_sessions WHERE id = ?', [sessionId]);
    if (!session) throw new Error('Session not found.');
    if (session.status === 'COMPLETED' || session.status === 'CANCELLED') {
      throw new Error('Session is already finalized.');
    }

    const now = new Date();
    let currentPauseSeconds = session.pause_total_seconds || 0;

    if (session.status === 'PAUSED' && session.last_pause_start) {
      const pauseDuration = Math.max(0, Math.floor((now.getTime() - new Date(session.last_pause_start).getTime()) / 1000));
      currentPauseSeconds += pauseDuration;
    }

    // Determine target basket/bill for assignment
    let finalBillId = billId || targetBillId || (session.bill_id ? Number(session.bill_id) : null);
    if (finalBillId) {
      const existingBill = get('SELECT status, customer_id FROM bills WHERE id = ?', [finalBillId]);
      if (!existingBill || existingBill.status === 'PAID' || existingBill.status === 'VOID') {
        finalBillId = null;
      }
    }

    // Failsafe fallback so stopping never crashes if called without billId
    if (!finalBillId) {
      const newBill = createOpenBill({
        customerId: session.customer_id || null,
        billType: 'ENTERTAINMENT',
        cashierId: userId,
        notes: `Entertainment session for ${session.station_name || 'Station'}`
      });
      finalBillId = newBill.id;
    }

    const targetBill = get('SELECT * FROM bills WHERE id = ?', [finalBillId]);
    const effectiveCustomerId = session.customer_id || (targetBill ? targetBill.customer_id : null);

    let customerMembershipId = session.customer_membership_id;
    if (!customerMembershipId && effectiveCustomerId) {
      const activeMem = get(`
        SELECT cm.id FROM customer_memberships cm
        WHERE cm.customer_id = ? AND cm.status = 'ACTIVE' AND cm.expiry_date >= date('now')
        ORDER BY cm.id DESC LIMIT 1
      `, [effectiveCustomerId]);
      if (activeMem) customerMembershipId = activeMem.id;
    }

    // Calculate final billing details with customer & membership context
    const priceCalc = calculateSessionPrice({
      serviceId: session.service_id,
      stationId: session.station_id,
      startTime: session.start_time,
      endTime: now,
      pauseTotalSeconds: currentPauseSeconds,
      isPauseBilled: Boolean(session.is_pause_billed),
      customerId: effectiveCustomerId,
      useMembershipBenefit: (session.free_hours_used_mins > 0) || Boolean(customerMembershipId),
      addons
    });

    // Deduct membership complimentary hours from ledger if used
    if (priceCalc.freeMinutesUsed > 0 && customerMembershipId) {
      const freeHoursUsedDecimal = roundCurrency(priceCalc.freeMinutesUsed / 60);
      const remainingHrs = roundCurrency(priceCalc.freeMinutesRemaining / 60);

      run(`
        INSERT INTO membership_benefit_ledger (
          customer_membership_id, service_id, session_id, action,
          hours_delta, hours_remaining, notes
        ) VALUES (?, ?, ?, 'USED', ?, ?, ?)
      `, [
        customerMembershipId,
        session.service_id,
        sessionId,
        -freeHoursUsedDecimal,
        remainingHrs,
        `Redeemed in Session #${sessionId}`
      ]);
    }

    // Mark session as COMPLETED and link to customer basket bill
    run(`
      UPDATE entertainment_sessions
      SET status = 'COMPLETED', bill_id = ?, customer_id = ?, customer_membership_id = ?, end_time = ?, pause_total_seconds = ?,
          free_hours_used_mins = ?, raw_base_charge = ?, min_charge = ?, min_charge_applied = ?,
          base_charge = ?, addons_charge = ?,
          discount_amount = ?, final_amount = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `, [
      finalBillId,
      effectiveCustomerId,
      customerMembershipId,
      now.toISOString(),
      currentPauseSeconds,
      priceCalc.freeMinutesUsed,
      priceCalc.rawBaseCharge,
      priceCalc.minChargeAmount,
      priceCalc.minChargeApplied ? 1 : 0,
      priceCalc.baseCharge,
      priceCalc.addonsCharge,
      priceCalc.discountAmount,
      priceCalc.finalAmount,
      sessionId
    ]);

    // Free the station IMMEDIATELY - station is now AVAILABLE for new customers!
    run("UPDATE stations SET status = 'AVAILABLE' WHERE id = ?", [session.station_id]);

    // Snapshot completed service charge onto the customer's open basket bill
    const station = get('SELECT * FROM stations WHERE id = ?', [session.station_id]);
    const alreadyAdded = get(`
      SELECT id FROM bill_items
      WHERE bill_id = ? AND item_type = 'ENTERTAINMENT' AND reference_id = ? AND session_start = ?
    `, [finalBillId, session.service_id, session.start_time]);

    let updatedBill = null;
    if (!alreadyAdded) {
      updatedBill = addItemToBill(finalBillId, {
        itemType: 'ENTERTAINMENT',
        referenceId: session.service_id,
        name: `${priceCalc.serviceName} (${station ? station.name : 'Station'})`,
        quantity: 1,
        unitPrice: priceCalc.baseCharge,
        discountAmount: priceCalc.discountAmount,
        taxRate: priceCalc.gstRate,
        addons: priceCalc.itemizedAddons,
        sessionStart: session.start_time,
        sessionEnd: now.toISOString(),
        sessionDurationMins: priceCalc.totalDurationMins,
        rawCharge: priceCalc.rawBaseCharge,
        minCharge: priceCalc.minChargeAmount,
        minChargeApplied: priceCalc.minChargeApplied ? 1 : 0
      });
    } else {
      updatedBill = getBillById(finalBillId);
    }

    recordAudit({
      userId,
      action: 'STOP_SESSION',
      entityType: 'ENTERTAINMENT_SESSION',
      entityId: sessionId,
      newValues: { finalAmount: priceCalc.finalAmount, durationMins: priceCalc.totalDurationMins, billId: finalBillId }
    });

    forceSave();
    try {
      enqueueOutbox('SESSION', sessionId);
      enqueueOutbox('STATION', session.station_id);
      // NOTE: Final bill remains a local basket until settled via processPayment.
    } catch (e) {}
    return {
      success: true,
      sessionId,
      billId: finalBillId,
      bill: updatedBill,
      summary: priceCalc
    };
  });
}

function resolveOrphanedSession(sessionId, { action = 'COMPLETE', notes = '', userId = null } = {}) {
  return transaction(() => {
    const session = get('SELECT * FROM entertainment_sessions WHERE id = ?', [sessionId]);
    if (!session) throw new Error('Session not found.');
    if (session.status !== 'RUNNING' && session.status !== 'PAUSED') {
      return { success: true, message: 'Session is already closed or completed.' };
    }

    const now = new Date();
    if (action === 'CANCEL') {
      run(`
        UPDATE entertainment_sessions
        SET status = 'CANCELLED', end_time = ?, notes = COALESCE(notes || ' ', '') || ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `, [now.toISOString(), ` [Resolved interrupted session: Cancelled. ${notes}]`, sessionId]);
      run("UPDATE stations SET status = 'AVAILABLE' WHERE id = ?", [session.station_id]);
    } else {
      // COMPLETE: Cap billable time safely at last active pause or reasonable duration
      let stopTime = now;
      if (session.last_pause_start) {
        stopTime = new Date(session.last_pause_start);
      }
      const priceCalc = calculateSessionPrice({
        serviceId: session.service_id,
        stationId: session.station_id,
        startTime: session.start_time,
        endTime: stopTime,
        pauseTotalSeconds: session.pause_total_seconds || 0,
        isPauseBilled: false,
        customerId: session.customer_id
      });

      run(`
        UPDATE entertainment_sessions
        SET status = 'COMPLETED', end_time = ?, base_charge = ?, final_amount = ?,
            notes = COALESCE(notes || ' ', '') || ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `, [stopTime.toISOString(), priceCalc.baseCharge, priceCalc.finalAmount, ` [Resolved interrupted session: Closed safely. ${notes}]`, sessionId]);
      run("UPDATE stations SET status = 'AVAILABLE' WHERE id = ?", [session.station_id]);
    }

    recordAudit({
      userId,
      action: 'RESOLVE_ORPHANED_SESSION',
      entityType: 'ENTERTAINMENT_SESSION',
      entityId: sessionId,
      reason: `Interrupted session #${sessionId} resolved (${action}): ${notes}`
    });

    forceSave();
    return { success: true, sessionId, action };
  });
}

module.exports = {
  getLiveSessions,
  startSession,
  pauseSession,
  resumeSession,
  transferStation,
  stopSession,
  resolveOrphanedSession
};

