const express = require('express');
const router = express.Router();
const { authenticateToken } = require('../middleware/auth');
const fcm = require('../services/firebaseConfigManager');
const { getSyncStatus, executeSyncPass, getQuotaMetrics } = require('../services/cloudSyncEngine');

/**
 * GET /api/firebase/config
 * Returns current Firebase status and sanitized configuration from .env / build
 */
router.get('/config', authenticateToken, (req, res) => {
  try {
    const configData = fcm.getSanitizedConfig();
    res.json({
      success: true,
      data: configData
    });
  } catch (err) {
    console.error('[API] Error getting Firebase config:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/firebase/test-connection
 * Tests cloud connectivity to the environment-configured Firebase project
 */
router.post('/test-connection', authenticateToken, async (req, res) => {
  try {
    const testResult = await fcm.testConnection();
    res.json({
      success: testResult.success,
      result: testResult
    });
  } catch (err) {
    console.error('[API] Error testing Firebase connection:', err);
    res.status(500).json({
      success: false,
      result: {
        success: false,
        status: 'ERROR',
        error: err.message,
        message: `Connection test error: ${err.message}`
      }
    });
  }
});

/**
 * GET /api/firebase/sync-status
 * Returns live outbox counts, anonymous auth status, and sync timestamps
 */
router.get('/sync-status', authenticateToken, (req, res) => {
  try {
    const status = getSyncStatus();
    res.json({
      success: true,
      data: status
    });
  } catch (err) {
    console.error('[API] Error getting sync status:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/firebase/sync-now
 * Manually flushes pending outbox mutations and pulls incoming cloud updates
 */
router.post('/sync-now', authenticateToken, async (req, res) => {
  try {
    const syncResult = await executeSyncPass();
    const updatedStatus = getSyncStatus();
    res.json({
      success: true,
      result: syncResult,
      status: updatedStatus
    });
  } catch (err) {
    console.error('[API] Error during manual sync:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/firebase/metrics
 * Telemetry endpoint providing live read/write counters, percentage of Spark limits, and circuit breaker status
 */
router.get('/metrics', authenticateToken, (req, res) => {
  try {
    const metrics = getQuotaMetrics();
    res.json({
      success: true,
      data: metrics
    });
  } catch (err) {
    console.error('[API] Error getting Firebase quota metrics:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
