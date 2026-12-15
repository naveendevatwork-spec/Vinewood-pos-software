const fs = require('fs');
const path = require('path');

/**
 * Lightweight zero-dependency .env parser
 */
function parseEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return {};
  const content = fs.readFileSync(filePath, 'utf-8');
  const env = {};
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx !== -1) {
      const key = trimmed.slice(0, eqIdx).trim();
      let val = trimmed.slice(eqIdx + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      env[key] = val;
    }
  }
  return env;
}

const rootEnvPath = path.resolve(__dirname, '../.env');
const fileEnv = parseEnvFile(rootEnvPath);

// Combine process.env and fileEnv (fileEnv overrides default empty placeholders)
const getVal = (key) => process.env[key] || fileEnv[key] || '';

const buildConfig = {
  apiKey: getVal('VITE_FIREBASE_API_KEY') || getVal('FIREBASE_API_KEY'),
  authDomain: getVal('VITE_FIREBASE_AUTH_DOMAIN') || getVal('FIREBASE_AUTH_DOMAIN'),
  projectId: getVal('VITE_FIREBASE_PROJECT_ID') || getVal('FIREBASE_PROJECT_ID'),
  storageBucket: getVal('VITE_FIREBASE_STORAGE_BUCKET') || getVal('FIREBASE_STORAGE_BUCKET'),
  messagingSenderId: getVal('VITE_FIREBASE_MESSAGING_SENDER_ID') || getVal('FIREBASE_MESSAGING_SENDER_ID'),
  appId: getVal('VITE_FIREBASE_APP_ID') || getVal('FIREBASE_APP_ID'),
  environment: getVal('VITE_FIREBASE_ENVIRONMENT') || getVal('NODE_ENV') || 'production',
  builtAt: new Date().toISOString()
};

const targetDir = path.resolve(__dirname, '../server/src/config');
if (!fs.existsSync(targetDir)) {
  fs.mkdirSync(targetDir, { recursive: true });
}

const targetPath = path.join(targetDir, 'firebase.build.json');
fs.writeFileSync(targetPath, JSON.stringify(buildConfig, null, 2), 'utf-8');
console.log(`[BUILD] Embedded Firebase build configuration for project [${buildConfig.projectId || 'unconfigured'}] -> ${targetPath}`);
