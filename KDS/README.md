# Vinewood Chef KDS (Kitchen Display System)

A dedicated, real-time Kitchen Display System (KDS) and Android Chef Application designed for café kitchen staff and chefs, integrated seamlessly into the **Vinewood POS** ecosystem via Firebase Firestore real-time synchronization.

---

## 1. Overview & Architecture

The Vinewood KDS consists of two synchronized surfaces backed by Firebase Firestore:
1. **POS Kitchen Display & Basket Integration**: Cashiers send café items from the Customer Basket with one click. Visual status indicators (`WAITING`, `PREPARING`, `READY`) with live elapsed timers update in real time. A dedicated full-screen KDS dashboard is accessible from the POS sidebar.
2. **Chef KDS Android Application**: A dedicated tablet and phone application for chefs to view incoming orders in real time, accept tickets (`PREPARING`), and mark items `READY` with sound notifications and live duration tracking.

```
┌─────────────────────────┐          ┌───────────────────────────┐
│       Vinewood POS      │          │    Vinewood Chef App      │
│  (Customer Basket &     │          │    (Android Tablet/Phone  │
│   KDS POS Dashboard)    │          │     Capacitor Web App)    │
└────────────┬────────────┘          └─────────────┬─────────────┘
             │                                     │
             │ Real-Time (onSnapshot)              │ Real-Time (onSnapshot)
             ▼                                     ▼
      ┌──────────────────────────────────────────────────┐
      │             Firebase Firestore                   │
      │        Collection: `kds_orders`                  │
      │  Doc ID: `kds_${basketId}_${itemId}` (Idempotent)│
      └──────────────────────────────────────────────────┘
```

---

## 2. Directory Structure

All files belonging to the Chef KDS application are organized inside this dedicated `KDS/` folder:

```
KDS/
├── VinewoodChefKDS.apk       # Ready-to-install Android APK (approx. 12.2 MB)
├── app-debug.apk             # Debug build APK copy
├── README.md                 # Complete documentation & developer guide
├── package.json              # Node dependencies for KDS React app
├── vite.config.ts            # Vite build configuration
├── tsconfig.json             # TypeScript configuration
├── capacitor.config.json     # Capacitor configuration
├── index.html                # App entry HTML template
├── public/logo.png           # Official Vinewood launcher logo
├── src/                      # Chef KDS React frontend
│   ├── main.tsx              # Application entry point
│   ├── App.tsx               # Main Chef KDS dashboard & live ticket board
│   ├── types.ts              # Data models and KDS status definitions
│   ├── firebaseConfig.ts     # Firebase initialization & Firestore listeners
│   └── index.css             # Tailwind & safe-area insets stylesheet
├── dist/                     # Production build web bundle
└── android/                  # Android Native project (Capacitor)
    ├── app/                  # Android app module with native Java wrapper & assets
    ├── build.gradle          # Root Gradle build configuration
    └── gradlew / gradlew.bat # Gradle wrapper scripts
```

---

## 3. Prebuilt Android APK

The Chef KDS Android Application has been built and is packaged directly inside this directory:
- **`KDS/VinewoodChefKDS.apk`** (approx. 12.2 MB)
- Also copied to **`KDS/app-debug.apk`**

### Installing on Chef Tablet or Phone:
1. Copy `VinewoodChefKDS.apk` to the target Android device via USB, Google Drive, or local network.
2. On the Android device, open your file manager and tap `VinewoodChefKDS.apk`.
3. If prompted, enable **"Install unknown apps"** in Android Settings for your file manager.
4. Tap **Install** and open **Vinewood Chef KDS**.
5. The app launches immediately into the live ticket display and starts listening for orders from the POS.

---

## 4. UI & Safe Area Design (Android Fixes)

### A. Android System Window Insets & Safe Areas
- **Edge-to-Edge Compatibility**: Uses `WindowCompat.setDecorFitsSystemWindows(window, false)` in `MainActivity.java` so the dark wine background extends naturally behind the status bar and navigation bar without black borders or jarring cutoffs.
- **Dynamic Inset Injection**: Android's `ViewCompat.setOnApplyWindowInsetsListener` queries the exact hardware insets (`WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()`), converts to density-independent pixels (`dp`), and dynamically sets CSS custom properties on the WebView document (`--safe-area-inset-top`, `--safe-area-inset-bottom`, `--safe-area-inset-left`, `--safe-area-inset-right`).
- **CSS Safe Areas**: Combines native browser `env(safe-area-inset-*)` with injected `--safe-area-inset-*` variables:
  - Top header padding: `calc(max(env(safe-area-inset-top, 0px), var(--safe-area-inset-top, 0px)) + 0.75rem)`
  - Bottom container padding: `calc(max(env(safe-area-inset-bottom, 0px), var(--safe-area-inset-bottom, 0px)) + 1.5rem)`
  - Status bar icons (time, battery, Wi-Fi, notifications) stay crisp white and never overlap interactive content.
  - Bottom Android navigation gesture bar is fully cleared.

### B. Cleaned Header
- Removed the old chef hat icon and the `CHEF KDS` badge next to the title.
- Clean, bold `VINEWOOD` branding with real-time Firebase connection pulse dot.
- Subtitle displaying `Live Kitchen Display System • HH:MM:SS` and live clock.
- Header maintains clean balance with sound chime toggle and order search bar on the right.

### C. Official Launcher Logo
- Generated adaptive and legacy icon mipmaps from the official Vinewood burgundy branding image (`#550B00` background with stylized white lettering).
- Adaptive foreground centered within the 66dp safe-zone circle to guarantee no clipping on any launcher shape (circle, squircle, rounded rectangle).
- Fully configured in `android:icon="@mipmap/ic_launcher"` and `android:roundIcon="@mipmap/ic_launcher_round"`.

---

## 5. Real-Time Firebase Data Flow

### Firestore Document Structure: `kds_orders/{docId}`
- **Doc ID Formula**: `kds_${basketId}_${itemId}`
  - *Guarantees idempotency: Cashiers tapping "Send to KDS" multiple times will update the existing ticket instead of creating duplicates.*

| Field | Type | Description |
|---|---|---|
| `orderNumber` | `string` | Display bill/basket number (e.g., `#B1`, `#1024`) |
| `basketId` | `string` | ID of the active bill/basket |
| `itemId` | `string` | Unique bill item identifier |
| `name` | `string` | Café item name (e.g., "Cappuccino", "Paneer Tikka Pizza") |
| `quantity` | `number` | Quantity ordered |
| `notes` | `string` | Customizations, special notes, or add-ons |
| `status` | `string` | `'WAITING'` \| `'PREPARING'` \| `'READY'` \| `'SERVED'` |
| `sentToKDSAt` | `number` | Server epoch timestamp when sent to kitchen |
| `preparingStartedAt` | `number \| null` | Epoch timestamp when chef accepted ticket |
| `readyAt` | `number \| null` | Epoch timestamp when chef marked item ready |
| `prepDurationSeconds` | `number \| null` | Actual seconds elapsed during preparation |

### Lifecycle States & Timers:
1. **NOT SENT**: Cashier has added a café item to the basket. A Burgundy send button (paper-plane icon) is displayed next to the item.
2. **WAITING**: Cashier taps the Burgundy send button. Ticket is written to `kds_orders` with status `'WAITING'` and `sentToKDSAt: Date.now()`. An Amber hourglass icon and live waiting timer (`00:00`) appear in the Customer Basket. Chef tablet plays an audio chime and displays the ticket under the Waiting queue.
3. **PREPARING**: Chef taps **"Accept / Start Prep"** on their tablet. Ticket status changes to `'PREPARING'` and `preparingStartedAt: Date.now()`. Customer basket immediately transitions to a Blue cooking pot icon with the live preparation timer ticking second-by-second.
4. **READY**: Chef finishes cooking and taps **"Mark Ready"**. Ticket status changes to `'READY'`, `readyAt: Date.now()` is recorded, and `prepDurationSeconds` is calculated. The Customer Basket updates instantly to a Green serving bell icon with the "READY" badge.
5. **SERVED**: Chef or staff can clear completed tickets by tapping **"Mark Served"** on the KDS view.

---

## 6. Building From Source

### Prerequisites:
- Node.js (v18+)
- Java JDK 21 (e.g. `C:\Users\navee\.jdks\jbr-21.0.11`)
- Android SDK (v34+)

### Commands:
```bash
# 1. Navigate to KDS directory
cd KDS

# 2. Build the web app
npm run build

# 3. Copy web assets to Android project
xcopy /E /I /Y dist android\app\src\main\assets\public

# 4. Compile the Android APK using Gradle & JDK 21
cd android
set JAVA_HOME=C:\Users\navee\.jdks\jbr-21.0.11
.\gradlew.bat assembleDebug

# 5. The APK will be placed in KDS/VinewoodChefKDS.apk
copy /Y app\build\outputs\apk\debug\app-debug.apk ..\VinewoodChefKDS.apk
```
