const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { all, get } = require('../db/database');
const { JWT_SECRET, JWT_EXPIRES_IN } = require('../config');
const { authenticateToken } = require('../middleware/auth');

// POST /api/auth/login
router.post('/login', (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ success: false, error: 'Username and password are required.' });
  }

  const user = get(`
    SELECT u.*, r.name as role_name, r.display_name as role_display
    FROM users u
    JOIN roles r ON u.role_id = r.id
    WHERE u.username = ? AND u.status = 'ACTIVE'
  `, [username]);

  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ success: false, error: 'Invalid username or password.' });
  }

  const token = jwt.sign(
    { id: user.id, username: user.username, role: user.role_name },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES_IN }
  );

  const { password_hash, ...safeUser } = user;
  res.json({ success: true, token, user: safeUser });
});

// GET /api/auth/me
router.get('/me', authenticateToken, (req, res) => {
  if (!req.user) return res.status(401).json({ success: false, error: 'Not authenticated.' });
  const { password_hash, ...safeUser } = req.user;
  res.json({ success: true, user: safeUser });
});

// GET /api/auth/staff (List active staff for quick counter switcher)
router.get('/staff', (req, res) => {
  const staffList = all(`
    SELECT u.id, u.name, u.username, u.email, u.phone, u.status,
           r.name as role_name, r.display_name as role_display
    FROM users u
    JOIN roles r ON u.role_id = r.id
    WHERE u.status = 'ACTIVE'
    ORDER BY u.id ASC
  `);
  res.json({ success: true, users: staffList });
});

// POST /api/auth/switch (Instant profile switcher for test/demo ease)
router.post('/switch', (req, res) => {
  const { userId } = req.body;
  const user = get(`
    SELECT u.*, r.name as role_name, r.display_name as role_display
    FROM users u
    JOIN roles r ON u.role_id = r.id
    WHERE u.id = ? AND u.status = 'ACTIVE'
  `, [userId]);

  if (!user) return res.status(404).json({ success: false, error: 'User not found.' });

  const token = jwt.sign(
    { id: user.id, username: user.username, role: user.role_name },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES_IN }
  );

  const { password_hash, ...safeUser } = user;
  res.json({ success: true, token, user: safeUser });
});

// POST /api/auth/refresh (Re-issue fresh token for active user or session)
router.post('/refresh', (req, res) => {
  const authHeader = req.headers['authorization'];
  let token = (authHeader && authHeader.split(' ')[1]) || req.body?.token;
  if (token === 'null' || token === 'undefined' || (typeof token === 'string' && token.trim() === '')) {
    token = null;
  }

  let userId = null;
  if (token) {
    try {
      const decoded = jwt.decode(token);
      if (decoded && decoded.id) userId = decoded.id;
    } catch (e) {}
  }
  if (!userId && req.body?.userId) {
    userId = req.body.userId;
  }

  // Find user or fallback to active admin
  let user = null;
  if (userId) {
    user = get('SELECT u.*, r.name as role_name, r.display_name as role_display FROM users u JOIN roles r ON u.role_id = r.id WHERE u.id = ? AND u.status = "ACTIVE"', [userId]);
  }
  if (!user) {
    user = get("SELECT u.*, r.name as role_name, r.display_name as role_display FROM users u JOIN roles r ON u.role_id = r.id WHERE u.status = 'ACTIVE' ORDER BY u.id ASC LIMIT 1");
  }

  if (!user) return res.status(401).json({ success: false, error: 'No active user found.' });

  const freshToken = jwt.sign(
    { id: user.id, username: user.username, role: user.role_name },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES_IN }
  );

  const { password_hash, ...safeUser } = user;
  res.json({ success: true, token: freshToken, user: safeUser });
});

module.exports = router;
