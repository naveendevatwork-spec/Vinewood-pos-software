/**
 * Firebase Client Configuration for Vinewood Chef KDS
 */
import { initializeApp, getApps, getApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';
import { getAuth } from 'firebase/auth';

export const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || '',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || ''
};

// Singleton Firebase App and Services
export const app = getApps().length === 0
  ? initializeApp(firebaseConfig, 'vinewood-chef-kds')
  : (getApps().find(a => a.name === 'vinewood-chef-kds') || getApps()[0]);

export const db = getFirestore(app);
export const auth = getAuth(app);
