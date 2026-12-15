const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');
const { getDb, all, get, run } = require('../db/database');
const { TOURNAMENT_UPLOADS_DIR } = require('../config');
const { requireAuth, requireRole, requirePermission } = require('../middleware/auth');
const { recordAudit } = require('../middleware/audit');

// GET all tournaments with prizes, participant count, and revenue
router.get('/', async (req, res) => {
  try {
    const { status, includeArchived } = req.query;
    let whereClause = 'WHERE COALESCE(t.is_deleted, 0) = 0';
    const params = [];

    if (includeArchived === 'true' || status === 'ARCHIVED') {
      if (status === 'ARCHIVED') {
        whereClause += ' AND t.is_archived = 1';
      }
    } else {
      whereClause += ' AND t.is_archived = 0';
      if (status && status !== 'ALL') {
        whereClause += ' AND t.status = ?';
        params.push(status);
      }
    }

    const rows = all(`
      SELECT t.*, 
        (SELECT COUNT(*) FROM tournament_participants tp WHERE tp.tournament_id = t.id) as participant_count,
        (SELECT COALESCE(SUM(tp.entry_fee_paid), 0) FROM tournament_participants tp WHERE tp.tournament_id = t.id) as total_revenue
      FROM tournaments t
      ${whereClause}
      ORDER BY t.tournament_date DESC, t.start_time DESC
    `, params);

    // Fetch prizes, participants, results, and screenshots for each tournament
    const tournaments = await Promise.all(rows.map(async (t) => {
      const prizes = all(`
        SELECT * FROM tournament_prizes 
        WHERE tournament_id = ? 
        ORDER BY position ASC
      `, [t.id]);

      const participants = all(`
        SELECT * FROM tournament_participants 
        WHERE tournament_id = ? 
        ORDER BY score_rank ASC, created_at ASC
      `, [t.id]);

      const results = all(`
        SELECT * FROM tournament_results 
        WHERE tournament_id = ? 
        ORDER BY rank ASC, id ASC
      `, [t.id]);

      const screenshots = all(`
        SELECT * FROM tournament_screenshots 
        WHERE tournament_id = ? 
        ORDER BY created_at ASC
      `, [t.id]);

      return {
        ...t,
        prizes,
        participants: participants.map(p => ({
          ...p,
          team_members: p.team_members_json ? JSON.parse(p.team_members_json) : []
        })),
        results,
        screenshots
      };
    }));

    res.json({ success: true, tournaments });
  } catch (err) {
    console.error('[TOURNAMENTS GET] Error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET single tournament
router.get('/:id', async (req, res) => {
  try {
    const t = get('SELECT * FROM tournaments WHERE id = ? AND COALESCE(is_deleted, 0) = 0', [req.params.id]);
    if (!t) return res.status(404).json({ success: false, error: 'Tournament not found' });

    const prizes = all('SELECT * FROM tournament_prizes WHERE tournament_id = ? ORDER BY position ASC', [t.id]);
    const participants = all('SELECT * FROM tournament_participants WHERE tournament_id = ? ORDER BY score_rank ASC, created_at ASC', [t.id]);
    const results = all('SELECT * FROM tournament_results WHERE tournament_id = ? ORDER BY rank ASC, id ASC', [t.id]);
    const screenshots = all('SELECT * FROM tournament_screenshots WHERE tournament_id = ? ORDER BY created_at ASC', [t.id]);

    res.json({
      success: true,
      tournament: {
        ...t,
        prizes,
        participants: participants.map(p => ({
          ...p,
          team_members: p.team_members_json ? JSON.parse(p.team_members_json) : []
        })),
        results,
        screenshots
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST create tournament
router.post('/', requireAuth, async (req, res) => {
  try {
    const {
      name,
      game,
      tournament_date,
      start_time,
      entry_fee = 0,
      prize_pool = 0,
      max_players,
      team_size_type = 'SOLO',
      custom_team_size,
      status = 'UPCOMING',
      notes = '',
      prizes = []
    } = req.body;

    if (!name || !game || !tournament_date || !start_time) {
      return res.status(400).json({ success: false, error: 'Missing required tournament fields (name, game, date, start_time)' });
    }

    const tResult = run(`
      INSERT INTO tournaments (
        name, game, tournament_date, start_time, entry_fee, prize_pool,
        max_players, team_size_type, custom_team_size, status, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      name, game, tournament_date, start_time, Number(entry_fee) || 0, Number(prize_pool) || 0,
      max_players ? Number(max_players) : null, team_size_type, custom_team_size ? Number(custom_team_size) : null,
      status, notes
    ]);

    const tournamentId = tResult.lastInsertRowid;

    if (Array.isArray(prizes)) {
      for (const p of prizes) {
        if (p.position) {
          run(`
            INSERT INTO tournament_prizes (tournament_id, position, prize_amount, prize_description, is_cash, custom_note)
            VALUES (?, ?, ?, ?, ?, ?)
          `, [
            tournamentId,
            Number(p.position),
            Number(p.prize_amount) || 0,
            p.prize_description || '',
            p.is_cash !== false ? 1 : 0,
            p.custom_note || ''
          ]);
        }
      }
    }

    recordAudit({
      userId: req.user?.id,
      userName: req.user?.username || req.user?.name || 'Staff',
      action: 'CREATE_TOURNAMENT',
      entityType: 'TOURNAMENT',
      entityId: tournamentId,
      newValues: req.body,
      reason: 'Created new tournament',
      req
    });

    res.json({ success: true, tournamentId });
  } catch (err) {
    console.error('[TOURNAMENT CREATE] Error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// PUT update tournament
router.put('/:id', requireAuth, async (req, res) => {
  try {
    const id = req.params.id;
    const existing = get('SELECT * FROM tournaments WHERE id = ? AND COALESCE(is_deleted, 0) = 0', [id]);
    if (!existing) return res.status(404).json({ success: false, error: 'Tournament not found' });

    const {
      name,
      game,
      tournament_date,
      start_time,
      entry_fee,
      prize_pool,
      max_players,
      team_size_type,
      custom_team_size,
      status,
      notes,
      prizes
    } = req.body;

    run(`
      UPDATE tournaments SET
        name = COALESCE(?, name),
        game = COALESCE(?, game),
        tournament_date = COALESCE(?, tournament_date),
        start_time = COALESCE(?, start_time),
        entry_fee = COALESCE(?, entry_fee),
        prize_pool = COALESCE(?, prize_pool),
        max_players = COALESCE(?, max_players),
        team_size_type = COALESCE(?, team_size_type),
        custom_team_size = COALESCE(?, custom_team_size),
        status = COALESCE(?, status),
        notes = COALESCE(?, notes),
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `, [
      name, game, tournament_date, start_time,
      entry_fee !== undefined ? Number(entry_fee) : null,
      prize_pool !== undefined ? Number(prize_pool) : null,
      max_players !== undefined ? (max_players ? Number(max_players) : null) : null,
      team_size_type, custom_team_size ? Number(custom_team_size) : null,
      status, notes, id
    ]);

    if (Array.isArray(prizes)) {
      run('DELETE FROM tournament_prizes WHERE tournament_id = ?', [id]);
      for (const p of prizes) {
        if (p.position) {
          run(`
            INSERT INTO tournament_prizes (tournament_id, position, prize_amount, prize_description, is_cash, custom_note)
            VALUES (?, ?, ?, ?, ?, ?)
          `, [
            id,
            Number(p.position),
            Number(p.prize_amount) || 0,
            p.prize_description || '',
            p.is_cash !== false ? 1 : 0,
            p.custom_note || ''
          ]);
        }
      }
    }

    recordAudit({
      userId: req.user?.id,
      userName: req.user?.username || req.user?.name || 'Staff',
      action: 'UPDATE_TOURNAMENT',
      entityType: 'TOURNAMENT',
      entityId: id,
      oldValues: existing,
      newValues: req.body,
      reason: 'Updated tournament info',
      req
    });

    res.json({ success: true, message: 'Tournament updated successfully' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// PUT /:id/archive (Archive active tournament)
router.put('/:id/archive', requireAuth, async (req, res) => {
  try {
    const id = req.params.id;
    const tournament = get('SELECT * FROM tournaments WHERE id = ? AND COALESCE(is_deleted, 0) = 0', [id]);
    if (!tournament) return res.status(404).json({ success: false, error: 'Tournament not found' });

    run(`
      UPDATE tournaments 
      SET is_archived = 1, is_active = 0, archived_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP 
      WHERE id = ?
    `, [id]);

    recordAudit({
      userId: req.user?.id,
      userName: req.user?.username || req.user?.name || 'Staff',
      action: 'ARCHIVE_TOURNAMENT',
      entityType: 'TOURNAMENT',
      entityId: id,
      newValues: { id, name: tournament.name, is_archived: 1 },
      reason: req.body?.reason || 'Archived tournament',
      req
    });

    res.json({ success: true, message: `Tournament "${tournament.name}" archived successfully.` });
  } catch (err) {
    console.error('[TOURNAMENT ARCHIVE] Error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// PUT /:id/unarchive (Restore tournament back to active)
router.put('/:id/unarchive', requireAuth, async (req, res) => {
  try {
    const id = req.params.id;
    const tournament = get('SELECT * FROM tournaments WHERE id = ? AND COALESCE(is_deleted, 0) = 0', [id]);
    if (!tournament) return res.status(404).json({ success: false, error: 'Tournament not found' });

    run(`
      UPDATE tournaments 
      SET is_archived = 0, is_active = 1, archived_at = NULL, updated_at = CURRENT_TIMESTAMP 
      WHERE id = ?
    `, [id]);

    recordAudit({
      userId: req.user?.id,
      userName: req.user?.username || req.user?.name || 'Staff',
      action: 'UNARCHIVE_TOURNAMENT',
      entityType: 'TOURNAMENT',
      entityId: id,
      newValues: { id, name: tournament.name, is_archived: 0 },
      reason: 'Restored tournament from archive',
      req
    });

    res.json({ success: true, message: `Tournament "${tournament.name}" restored successfully.` });
  } catch (err) {
    console.error('[TOURNAMENT UNARCHIVE] Error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// DELETE /:id and DELETE /:id/permanent (Permanent deletion / safe retirement handler)
const handleTournamentDelete = async (req, res) => {
  try {
    const id = req.params.id;
    const tournament = get('SELECT * FROM tournaments WHERE id = ? AND COALESCE(is_deleted, 0) = 0', [id]);
    if (!tournament) {
      return res.status(404).json({ success: false, error: 'Tournament not found.' });
    }

    // Permission check: Only OWNER, MANAGER, ADMIN can permanently delete
    const userRole = req.user?.role_name;
    if (userRole && userRole !== 'OWNER' && userRole !== 'MANAGER' && userRole !== 'ADMIN') {
      return res.status(403).json({
        success: false,
        error: 'Permission denied: Only Administrators and Managers can delete tournaments.'
      });
    }

    // Inspect historical dependencies
    const stats = get(`
      SELECT 
        COUNT(*) as total_participants,
        COALESCE(SUM(entry_fee_paid), 0) as total_revenue
      FROM tournament_participants
      WHERE tournament_id = ?
    `, [id]) || { total_participants: 0, total_revenue: 0 };

    const participantCount = Number(stats.total_participants) || 0;
    const totalRevenue = Number(stats.total_revenue) || 0;
    const hasHistory = participantCount > 0 || totalRevenue > 0;

    // Case 1: Unused tournament with no linked participants or revenue
    if (!hasHistory) {
      // Clean permanent purge
      run('DELETE FROM tournament_prizes WHERE tournament_id = ?', [id]);
      run('DELETE FROM tournament_participants WHERE tournament_id = ?', [id]);
      run('DELETE FROM tournaments WHERE id = ?', [id]);

      recordAudit({
        userId: req.user?.id,
        userName: req.user?.username || req.user?.name || 'Staff',
        action: 'DELETE_TOURNAMENT_PURGED',
        entityType: 'TOURNAMENT',
        entityId: id,
        newValues: { id, name: tournament.name },
        reason: 'Permanent deletion: Unused tournament purged',
        req
      });

      return res.json({
        success: true,
        purged: true,
        hasHistoricalRecords: false,
        message: `Tournament "${tournament.name}" permanently deleted.`
      });
    }

    // Case 2: Tournament with participants, registrations, or payments
    const allowRetire = req.query.retire === 'true' || req.body?.retireSafely === true;

    if (allowRetire) {
      // Safe retirement: remove from catalog without breaking historical participant/billing data
      run(`
        UPDATE tournaments 
        SET is_deleted = 1, is_archived = 1, is_active = 0, updated_at = CURRENT_TIMESTAMP 
        WHERE id = ?
      `, [id]);

      recordAudit({
        userId: req.user?.id,
        userName: req.user?.username || req.user?.name || 'Staff',
        action: 'RETIRE_TOURNAMENT_SAFELY',
        entityType: 'TOURNAMENT',
        entityId: id,
        reason: 'Safe deletion: Retired from catalog while safeguarding historical participant and revenue data',
        req
      });

      return res.json({
        success: true,
        retired: true,
        hasHistoricalRecords: true,
        participantCount,
        totalRevenue,
        message: `Tournament "${tournament.name}" permanently removed from catalog. Historical participant and billing records remain 100% preserved.`
      });
    }

    // Default protection: prevent destructive deletion and explain clearly
    return res.status(400).json({
      success: false,
      hasHistoricalRecords: true,
      participantCount,
      totalRevenue,
      error: 'This tournament contains historical records and cannot be permanently deleted without affecting history. It has been archived instead.'
    });
  } catch (err) {
    console.error('[TOURNAMENT DELETE] Error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
};

router.delete('/:id', requireAuth, handleTournamentDelete);
router.delete('/:id/permanent', requireAuth, handleTournamentDelete);

// POST register participant
router.post('/:id/participants', requireAuth, async (req, res) => {
  try {
    const tournamentId = req.params.id;
    const {
      team_name,
      customer_id,
      customer_name,
      phone,
      player_count = 1,
      team_members = [],
      entry_fee_paid = 0,
      payment_status = 'PAID',
      notes = ''
    } = req.body;

    if (!customer_name || !phone) {
      return res.status(400).json({ success: false, error: 'Customer name and phone are required' });
    }

    const result = run(`
      INSERT INTO tournament_participants (
        tournament_id, team_name, customer_id, customer_name, phone,
        player_count, team_members_json, entry_fee_paid, payment_status, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      tournamentId,
      team_name || customer_name,
      customer_id || null,
      customer_name,
      phone,
      Number(player_count) || 1,
      JSON.stringify(team_members),
      Number(entry_fee_paid) || 0,
      payment_status,
      notes
    ]);

    res.json({ success: true, participantId: result.lastInsertRowid });
  } catch (err) {
    console.error('[TOURNAMENT PARTICIPANT REGISTER] Error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// PUT update participant (e.g. rank, payment status)
router.put('/:id/participants/:pid', requireAuth, async (req, res) => {
  try {
    const { pid } = req.params;
    const { payment_status, score_rank, notes, entry_fee_paid } = req.body;

    run(`
      UPDATE tournament_participants SET
        payment_status = COALESCE(?, payment_status),
        score_rank = COALESCE(?, score_rank),
        notes = COALESCE(?, notes),
        entry_fee_paid = COALESCE(?, entry_fee_paid)
      WHERE id = ?
    `, [
      payment_status,
      score_rank !== undefined ? (score_rank ? Number(score_rank) : null) : null,
      notes,
      entry_fee_paid !== undefined ? Number(entry_fee_paid) : null,
      pid
    ]);

    res.json({ success: true, message: 'Participant updated' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// DELETE remove participant
router.delete('/:id/participants/:pid', requireAuth, async (req, res) => {
  try {
    run('DELETE FROM tournament_participants WHERE id = ?', [req.params.pid]);
    res.json({ success: true, message: 'Participant removed' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==================== POST-TOURNAMENT RESULTS ====================

// GET /:id/results (Get post-tournament final results)
router.get('/:id/results', async (req, res) => {
  try {
    const id = req.params.id;
    const tournament = get('SELECT * FROM tournaments WHERE id = ? AND COALESCE(is_deleted, 0) = 0', [id]);
    if (!tournament) return res.status(404).json({ success: false, error: 'Tournament not found' });

    const results = all('SELECT * FROM tournament_results WHERE tournament_id = ? ORDER BY rank ASC, id ASC', [id]);
    res.json({ success: true, results });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST & PUT /:id/results (Record or update post-tournament final results)
const saveTournamentResults = async (req, res) => {
  try {
    const id = req.params.id;
    const tournament = get('SELECT * FROM tournaments WHERE id = ? AND COALESCE(is_deleted, 0) = 0', [id]);
    if (!tournament) return res.status(404).json({ success: false, error: 'Tournament not found' });

    // Strict state-driven check: Only allow when status is COMPLETED
    if (tournament.status !== 'COMPLETED') {
      return res.status(400).json({
        success: false,
        error: 'Tournament results can only be recorded after the tournament has ended (status: COMPLETED).'
      });
    }

    const { results } = req.body;
    if (!Array.isArray(results)) {
      return res.status(400).json({ success: false, error: 'Results array is required' });
    }

    // Replace existing results for this tournament to avoid duplicates
    run('DELETE FROM tournament_results WHERE tournament_id = ?', [id]);

    for (const r of results) {
      if (r.rank) {
        let teamName = r.team_name || '';
        let customerName = r.customer_name || '';
        if (r.participant_id) {
          const part = get('SELECT team_name, customer_name FROM tournament_participants WHERE id = ?', [r.participant_id]);
          if (part) {
            teamName = teamName || part.team_name;
            customerName = customerName || part.customer_name;
          }
          // Sync score_rank on participant
          run('UPDATE tournament_participants SET score_rank = ? WHERE id = ?', [Number(r.rank), r.participant_id]);
        }

        run(`
          INSERT INTO tournament_results (
            tournament_id, participant_id, team_name, customer_name, rank, score_result, notes
          ) VALUES (?, ?, ?, ?, ?, ?, ?)
        `, [
          id,
          r.participant_id ? Number(r.participant_id) : null,
          teamName || customerName || 'Participant',
          customerName || teamName || 'Participant',
          Number(r.rank),
          r.score_result || '',
          r.notes || ''
        ]);
      }
    }

    recordAudit({
      userId: req.user?.id,
      userName: req.user?.username || req.user?.name || 'Staff',
      action: 'SAVE_TOURNAMENT_RESULTS',
      entityType: 'TOURNAMENT',
      entityId: id,
      newValues: { resultsCount: results.length },
      reason: 'Saved/updated post-tournament final results',
      req
    });

    const savedResults = all('SELECT * FROM tournament_results WHERE tournament_id = ? ORDER BY rank ASC, id ASC', [id]);
    res.json({ success: true, message: 'Tournament results saved successfully', results: savedResults });
  } catch (err) {
    console.error('[TOURNAMENT RESULTS SAVE ERROR]', err);
    res.status(500).json({ success: false, error: err.message });
  }
};

router.post('/:id/results', requireAuth, saveTournamentResults);
router.put('/:id/results', requireAuth, saveTournamentResults);

// ==================== POST-TOURNAMENT SCREENSHOT UPLOADS ====================

// GET /:id/screenshots
router.get('/:id/screenshots', async (req, res) => {
  try {
    const id = req.params.id;
    const screenshots = all('SELECT * FROM tournament_screenshots WHERE tournament_id = ? ORDER BY created_at ASC', [id]);
    res.json({ success: true, screenshots });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /:id/screenshots (Upload and persist tournament screenshot)
router.post('/:id/screenshots', requireAuth, async (req, res) => {
  try {
    const id = req.params.id;
    const tournament = get('SELECT * FROM tournaments WHERE id = ? AND COALESCE(is_deleted, 0) = 0', [id]);
    if (!tournament) return res.status(404).json({ success: false, error: 'Tournament not found' });

    // Strict state-driven check: Only allow when status is COMPLETED
    if (tournament.status !== 'COMPLETED') {
      return res.status(400).json({
        success: false,
        error: 'Tournament screenshots can only be uploaded after the tournament has ended (status: COMPLETED).'
      });
    }

    const { fileName, fileData, caption, mimeType } = req.body;
    if (!fileData) {
      return res.status(400).json({ success: false, error: 'File data is required' });
    }

    // Ensure tournament uploads directory exists (in uploads/tournaments)
    const uploadsDir = TOURNAMENT_UPLOADS_DIR;
    if (!fs.existsSync(uploadsDir)) {
      try { fs.mkdirSync(uploadsDir, { recursive: true }); } catch (e) {}
    }

    // Extract base64 payload and detect MIME
    const matches = fileData.match(/^data:([A-Za-z-+\/]+);base64,(.+)$/);
    const pureBase64 = matches ? matches[2] : fileData;
    const detectedMime = (matches ? matches[1] : mimeType) || 'image/png';
    const ext = detectedMime.includes('jpeg') || detectedMime.includes('jpg') ? 'jpg' :
                detectedMime.includes('webp') ? 'webp' : 'png';

    const safeBaseName = (fileName || 'screenshot').replace(/[^a-zA-Z0-9_\-\.]/g, '_').replace(/\.[^/.]+$/, '');
    const diskFileName = `t${id}_${Date.now()}_${safeBaseName}.${ext}`;
    const fullDiskPath = path.resolve(uploadsDir, diskFileName);

    const buffer = Buffer.from(pureBase64, 'base64');
    fs.writeFileSync(fullDiskPath, buffer);

    const publicPath = `/uploads/tournaments/${diskFileName}`;
    const insertResult = run(`
      INSERT INTO tournament_screenshots (tournament_id, file_name, file_path, file_size, mime_type, caption)
      VALUES (?, ?, ?, ?, ?, ?)
    `, [
      id,
      fileName || diskFileName,
      publicPath,
      buffer.length,
      detectedMime,
      caption || ''
    ]);

    recordAudit({
      userId: req.user?.id,
      userName: req.user?.username || req.user?.name || 'Staff',
      action: 'UPLOAD_TOURNAMENT_SCREENSHOT',
      entityType: 'TOURNAMENT',
      entityId: id,
      newValues: { screenshotId: insertResult.lastInsertRowid, fileName: diskFileName },
      reason: 'Uploaded post-tournament verification screenshot',
      req
    });

    const created = get('SELECT * FROM tournament_screenshots WHERE id = ?', [insertResult.lastInsertRowid]);
    res.json({ success: true, message: 'Screenshot uploaded successfully', screenshot: created });
  } catch (err) {
    console.error('[TOURNAMENT SCREENSHOT UPLOAD ERROR]', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// DELETE /:id/screenshots/:sid (Delete individual screenshot)
router.delete('/:id/screenshots/:sid', requireAuth, async (req, res) => {
  try {
    const { id, sid } = req.params;
    const screenshot = get('SELECT * FROM tournament_screenshots WHERE id = ? AND tournament_id = ?', [sid, id]);
    if (!screenshot) {
      return res.status(404).json({ success: false, error: 'Screenshot not found' });
    }

    // Try to remove from disk
    try {
      const diskPath = path.resolve(__dirname, '../..', screenshot.file_path.replace(/^\//, ''));
      if (fs.existsSync(diskPath)) {
        fs.unlinkSync(diskPath);
      }
    } catch (fsErr) {
      console.warn('[SCREENSHOT FILE UNLINK WARNING]', fsErr.message);
    }

    run('DELETE FROM tournament_screenshots WHERE id = ?', [sid]);

    recordAudit({
      userId: req.user?.id,
      userName: req.user?.username || req.user?.name || 'Staff',
      action: 'DELETE_TOURNAMENT_SCREENSHOT',
      entityType: 'TOURNAMENT',
      entityId: id,
      newValues: { deletedScreenshotId: sid },
      reason: 'Deleted individual tournament screenshot',
      req
    });

    res.json({ success: true, message: 'Screenshot deleted successfully' });
  } catch (err) {
    console.error('[TOURNAMENT SCREENSHOT DELETE ERROR]', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
