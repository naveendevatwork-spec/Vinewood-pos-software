/**
 * Firebase Client Configuration (Environment & Build-time Inlined)
 * 
 * Vite inlines all `import.meta.env.VITE_FIREBASE_*` variables at compile time.
 * In the production Windows EXE, these values are baked directly into the frontend bundle
 * with zero dependency on a .env file being present on the client's machine.
 */

export interface FirebaseClientConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  environment: string;
}

export const firebaseConfig: FirebaseClientConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || '',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '',
  environment: import.meta.env.VITE_FIREBASE_ENVIRONMENT || 'development',
};

/**
 * Checks whether Firebase is properly configured with non-placeholder credentials.
 */
export const isFirebaseConfigured = (): boolean => {
  const { projectId, apiKey } = firebaseConfig;
  if (!projectId || !apiKey) return false;
  if (projectId === 'your_project_id' || projectId.includes('YOUR_')) return false;
  if (apiKey === 'your_api_key' || apiKey.includes('YOUR_')) return false;
  return true;
};
