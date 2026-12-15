const express = require('express');
const router = express.Router();
const { authenticateToken } = require('../middleware/auth');
const { get } = require('../db/database');
const {
  getLiveSessions,
  startSession,
  pauseSession,
  resumeSession,
  transferStation,
  stopSession,
  resolveOrphanedSession
} = require('../services/timerService');
const { addItemToBill, createOpenBill } = require('../services/billingService');

// GET /api/sessions/live
router.get('/live', (req, res) => {
  try {
    const live = getLiveSessions();
    res.json({ success: true, sessions: live });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/sessions/start
router.post('/start', authenticateToken, (req, res) => {
  try {
    const stationId = req.body.stationId || req.body.station_id;
    let serviceId = req.body.serviceId || req.body.service_id;
    const customerId = req.body.customerId !== undefined ? req.body.customerId : (req.body.customer_id !== undefined ? req.body.customer_id : null);
    const billId = req.body.billId || req.body.bill_id || null;
    const useMembershipBenefit = req.body.useMembershipBenefit || req.body.use_membership_benefit || false;
    const addons = req.body.addons || [];
    const notes = req.body.notes || '';

    if (!stationId) {
      return res.status(400).json({ success: false, error: 'Station ID is required.' });
    }

    if (!serviceId) {
      const st = get('SELECT service_id FROM stations WHERE id = ?', [stationId]);
      if (st) serviceId = st.service_id;
    }

    if (!serviceId) {
      return res.status(400).json({ success: false, error: 'Station and Service are required.' });
    }

    const result = startSession({
      stationId,
      serviceId,
      customerId,
      billId,
      useMembershipBenefit,
      addons,
      notes,
      startTime: req.body.startTime,
      userId: req.user?.id
    });

    res.json(result);
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// POST /api/sessions/:id/pause
router.post('/:id/pause', authenticateToken, (req, res) => {
  try {
    const sessionId = req.params.id;
    const { reason } = req.body;
    const result = pauseSession(sessionId, reason, req.user?.id);
    res.json(result);
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// POST /api/sessions/:id/resume
router.post('/:id/resume', authenticateToken, (req, res) => {
  try {
    const sessionId = req.params.id;
    const result = resumeSession(sessionId, req.user?.id);
    res.json(result);
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// POST /api/sessions/:id/transfer
router.post('/:id/transfer', authenticateToken, (req, res) => {
  try {
    const sessionId = req.params.id;
    const { newStationId, targetStationId } = req.body;
    const targetId = newStationId || targetStationId;
    if (!targetId) return res.status(400).json({ success: false, error: 'Target station is required.' });

    const result = transferStation(sessionId, targetId, req.user?.id);
    res.json(result);
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// PUT /api/sessions/:id/transfer
router.put('/:id/transfer', authenticateToken, (req, res) => {
  try {
    const sessionId = req.params.id;
    const { newStationId, targetStationId } = req.body;
    const targetId = newStationId || targetStationId;
    if (!targetId) return res.status(400).json({ success: false, error: 'Target station is required.' });

    const result = transferStation(sessionId, targetId, req.user?.id);
    res.json(result);
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});


// POST /api/sessions/:id/stop
router.post('/:id/stop', authenticateToken, (req, res) => {
  try {
    const sessionId = req.params.id;
    const { addons = [], billId = null, targetBillId = null, customerId = null, endTime = null } = req.body;

    const result = stopSession(sessionId, {
      addons,
      billId: billId || targetBillId,
      endTime,
      userId: req.user?.id
    });

    res.json({
      ...result,
      bill: result.bill
    });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// POST /api/sessions/:id/resolve-orphaned (Safely resolve an interrupted/abandoned session)
router.post('/:id/resolve-orphaned', authenticateToken, (req, res) => {
  try {
    const sessionId = Number(req.params.id);
    const { action = 'COMPLETE', notes = '' } = req.body;
    const result = resolveOrphanedSession(sessionId, { action, notes, userId: req.user?.id });
    res.json(result);
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// POST /api/sessions/resolve-all-orphaned (Safely resolve all orphaned sessions)
router.post('/resolve-all-orphaned', authenticateToken, (req, res) => {
  try {
    const { action = 'COMPLETE', notes = 'Batch resolved orphaned sessions' } = req.body;
    const live = getLiveSessions();
    const orphaned = live.filter(s => s.isOrphaned);
    const results = [];
    for (const s of orphaned) {
      results.push(resolveOrphanedSession(s.id, { action, notes, userId: req.user?.id }));
    }
    res.json({ success: true, count: results.length, results });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

module.exports = router;
