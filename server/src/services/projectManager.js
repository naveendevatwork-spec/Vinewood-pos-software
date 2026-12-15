/**
 * VINEWOOD POS – Installation & Project Identity Verification
 * 
 * Architecture Principles:
 * - Each application installation is 100% self-contained in its own software directory.
 * - Local SQLite database is never silently purged or cross-contaminated.
 * - Switching Firebase projects simply binds the project identity to local sync metadata.
 */

const { DB_PATH } = require('../config');
const db = require('../db/database');

/**
 * Verifies or updates the active project identity binding in local sync metadata.
 * Never deletes local operational data!
 */
function handleProjectIdentity(configuredProjectId) {
  if (!configuredProjectId || configuredProjectId === 'your_project_id' || configuredProjectId.includes('YOUR_')) {
    return { switched: false, currentProjectId: 'local_only', status: 'UNCONFIGURED' };
  }

  try {
    const row = db.get("SELECT value FROM cloud_sync_metadata WHERE key = 'current_project_id'");
    const storedProjectId = row ? row.value : null;

    if (!storedProjectId || storedProjectId !== configuredProjectId) {
      console.log(`[PROJECT IDENTITY] Setting active cloud project binding: [${configuredProjectId}]`);
      db.run(
        "INSERT INTO cloud_sync_metadata (key, value, updated_at) VALUES ('current_project_id', ?, CURRENT_TIMESTAMP) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP",
        [configuredProjectId]
      );
      db.forceSave();
      return { switched: Boolean(storedProjectId && storedProjectId !== configuredProjectId), currentProjectId: configuredProjectId };
    }

    return { switched: false, currentProjectId: configuredProjectId };
  } catch (err) {
    console.warn('[PROJECT IDENTITY] Notice verifying project identity:', err.message);
    return { error: err.message };
  }
}

module.exports = {
  handleProjectIdentity
};
