const { initializeApp, getApps } = require('firebase/app');
const { getAuth, signInAnonymously, onAuthStateChanged } = require('firebase/auth');
const { getFirestore } = require('firebase/firestore/lite');
const { getFirebaseConfig } = require('../config');

let appInstance = null;
let authInstance = null;
let firestoreInstance = null;
let currentAuthUser = null;
let authInProgress = null;

/**
 * Initializes the Firebase App instance using configuration from .env or embedded build config.
 */
function getFirebaseApp() {
  if (appInstance) return appInstance;

  const existingApps = getApps();
  if (existingApps.length > 0) {
    appInstance = existingApps[0];
    return appInstance;
  }

  const config = getFirebaseConfig();
  if (!config.isConfigured) {
    return null;
  }

  appInstance = initializeApp(config, 'vinewood-pos-server');
  return appInstance;
}

/**
 * Returns the Firebase Auth instance.
 */
function getFirebaseAuth() {
  if (authInstance) return authInstance;
  const app = getFirebaseApp();
  if (!app) return null;
  authInstance = getAuth(app);
  return authInstance;
}

/**
 * Returns the Cloud Firestore instance.
 */
function getFirebaseFirestore() {
  if (firestoreInstance) return firestoreInstance;
  const app = getFirebaseApp();
  if (!app) return null;
  firestoreInstance = getFirestore(app);
  return firestoreInstance;
}

/**
 * Performs persistent background Anonymous Authentication with automatic token refresh.
 * No cashier login or manual approval required.
 */
async function ensureAuthenticated() {
  const auth = getFirebaseAuth();
  if (!auth) {
    return { success: false, error: 'Firebase not configured in .env' };
  }

  if (auth.currentUser) {
    currentAuthUser = auth.currentUser;
    return { success: true, user: auth.currentUser, uid: auth.currentUser.uid };
  }

  // Prevent multiple concurrent sign-in calls
  if (authInProgress) {
    return authInProgress;
  }

  authInProgress = (async () => {
    try {
      console.log('[FIREBASE AUTH] Performing background Anonymous Authentication...');
      const userCredential = await signInAnonymously(auth);
      currentAuthUser = userCredential.user;
      console.log(`[FIREBASE AUTH] Anonymous Authentication successful! UID: ${currentAuthUser.uid}`);
      return { success: true, user: currentAuthUser, uid: currentAuthUser.uid };
    } catch (err) {
      console.error('[FIREBASE AUTH] Background Anonymous Authentication failed:', err.message);
      return { success: false, error: err.message };
    } finally {
      authInProgress = null;
    }
  })();

  return authInProgress;
}

/**
 * Returns current auth state summary.
 */
function getAuthState() {
  const auth = getFirebaseAuth();
  return {
    isConfigured: Boolean(getFirebaseApp()),
    isAuthenticated: Boolean(auth?.currentUser),
    uid: auth?.currentUser?.uid || null,
    isAnonymous: auth?.currentUser?.isAnonymous || false
  };
}

module.exports = {
  getFirebaseApp,
  getFirebaseAuth,
  getFirebaseFirestore,
  ensureAuthenticated,
  getAuthState
};
