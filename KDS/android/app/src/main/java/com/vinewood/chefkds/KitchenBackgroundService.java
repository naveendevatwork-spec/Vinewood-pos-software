package com.vinewood.chefkds;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.ConnectivityManager;
import android.net.NetworkInfo;
import android.net.Uri;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import android.os.SystemClock;
import android.util.Log;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * KitchenBackgroundService
 * 
 * Persistent native Android Foreground Service that monitors Firestore for incoming
 * waiting food orders in the background even when the KDS application is minimized,
 * the phone is locked, or the user is inside other applications (like WhatsApp).
 * 
 * When a new order arrives while KDS is in the background:
 * - Triggers an immediate heads-up Android notification with sound and vibration.
 * - Displays Order # (e.g., "New Order – VW-008"), customer name, and item summary.
 * - Tapping the notification opens KDS and automatically focuses/filters for that order.
 * - When KDS is in the foreground, system notifications are suppressed to let the in-app chime sound play.
 */
public class KitchenBackgroundService extends Service {

    private static final String TAG = "KitchenBgService";
    public static final String ONGOING_CHANNEL_ID = "kds_background_service";
    public static final String ALERT_CHANNEL_ID = "kds_new_orders";
    private static final int FOREGROUND_NOTIFICATION_ID = 9101;

    private String getFirebaseApiKey() {
        int resId = getResources().getIdentifier("google_api_key", "string", getPackageName());
        return resId != 0 ? getString(resId) : "";
    }

    private String getFirestoreProjectId() {
        int resId = getResources().getIdentifier("project_id", "string", getPackageName());
        return resId != 0 ? getString(resId) : "";
    }

    private PowerManager.WakeLock wakeLock;
    private Thread workerThread;
    private volatile boolean isRunning = false;

    // Cache of already notified or seen waiting orders and items to prevent duplicate notifications
    private static final Set<String> notifiedOrderKeys = Collections.synchronizedSet(new HashSet<>());
    private static final Map<String, Set<String>> seenOrderItemsMap = new java.util.concurrent.ConcurrentHashMap<>();
    private boolean isInitialSeed = true;

    public static void markOrderNotified(String orderNumber) {
        if (orderNumber != null && !orderNumber.trim().isEmpty()) {
            String key = formatDisplayOrderNumber(orderNumber.trim());
            notifiedOrderKeys.add(key);
            seenOrderItemsMap.computeIfAbsent(key, k -> Collections.synchronizedSet(new HashSet<>()));
        }
    }

    public static void markOrderItemNotified(String orderNumber, String itemKey) {
        if (orderNumber != null && itemKey != null) {
            String key = formatDisplayOrderNumber(orderNumber.trim());
            Set<String> set = seenOrderItemsMap.computeIfAbsent(key, k -> Collections.synchronizedSet(new HashSet<>()));
            set.add(itemKey);
            notifiedOrderKeys.add(key);
        }
    }

    // Cached Firebase ID token and expiration timestamp
    private String cachedIdToken = null;
    private long tokenExpiryTimeMs = 0L;

    @Override
    public void onCreate() {
        super.onCreate();
        createNotificationChannels();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        acquireWakeLock();
        startForegroundNotification();
        startMonitoringThread();
        return START_STICKY;
    }

    private void acquireWakeLock() {
        try {
            if (wakeLock == null) {
                PowerManager powerManager = (PowerManager) getSystemService(Context.POWER_SERVICE);
                if (powerManager != null) {
                    wakeLock = powerManager.newWakeLock(
                        PowerManager.PARTIAL_WAKE_LOCK,
                        "VinewoodKDS::KitchenMonitorLock"
                    );
                    wakeLock.setReferenceCounted(false);
                    // 24 hours safety timeout
                    wakeLock.acquire(24 * 60 * 60 * 1000L);
                }
            }
        } catch (Exception e) {
            Log.e(TAG, "Error acquiring wake lock", e);
        }
    }

    private void startForegroundNotification() {
        try {
            Intent notificationIntent = new Intent(this, MainActivity.class);
            notificationIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);

            int pendingFlags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                pendingFlags |= PendingIntent.FLAG_IMMUTABLE;
            }
            PendingIntent pendingIntent = PendingIntent.getActivity(this, 0, notificationIntent, pendingFlags);

            Notification notification = new NotificationCompat.Builder(this, ONGOING_CHANNEL_ID)
                .setContentTitle("Vinewood Kitchen Display System")
                .setContentText("Active • Monitoring new orders in background")
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentIntent(pendingIntent)
                .setOngoing(true)
                .setPriority(NotificationCompat.PRIORITY_LOW)
                .setCategory(NotificationCompat.CATEGORY_SERVICE)
                .build();

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                startForeground(FOREGROUND_NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);
            } else {
                startForeground(FOREGROUND_NOTIFICATION_ID, notification);
            }
        } catch (Exception e) {
            Log.e(TAG, "Error starting foreground notification", e);
        }
    }

    private void createNotificationChannels() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager == null) return;

            // 1. Silent ongoing service channel
            NotificationChannel ongoingChannel = new NotificationChannel(
                ONGOING_CHANNEL_ID,
                "Kitchen Monitor Background Service",
                NotificationManager.IMPORTANCE_LOW
            );
            ongoingChannel.setDescription("Keeps KDS alive in background for real-time order alerts");
            ongoingChannel.setShowBadge(false);
            manager.createNotificationChannel(ongoingChannel);

            // 2. High-importance heads-up alert channel
            NotificationChannel alertChannel = new NotificationChannel(
                ALERT_CHANNEL_ID,
                "New Kitchen Orders",
                NotificationManager.IMPORTANCE_HIGH
            );
            alertChannel.setDescription("Alerts when new food orders are sent to the kitchen");
            alertChannel.enableVibration(true);
            alertChannel.setVibrationPattern(new long[]{0, 300, 150, 300});
            alertChannel.enableLights(true);
            alertChannel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);

            Uri defaultSoundUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
            AudioAttributes audioAttributes = new AudioAttributes.Builder()
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                .build();
            alertChannel.setSound(defaultSoundUri, audioAttributes);

            manager.createNotificationChannel(alertChannel);
        }
    }

    private synchronized void startMonitoringThread() {
        if (isRunning && workerThread != null && workerThread.isAlive()) {
            return;
        }

        isRunning = true;
        workerThread = new Thread(new Runnable() {
            @Override
            public void run() {
                Log.i(TAG, "Background order monitoring thread started");
                while (isRunning) {
                    try {
                        if (isNetworkAvailable()) {
                            checkWaitingOrders();
                        }
                    } catch (Throwable t) {
                        Log.w(TAG, "Error in background order check cycle: " + t.getMessage());
                    }

                    try {
                        // Poll every 3.5 seconds
                        Thread.sleep(3500);
                    } catch (InterruptedException e) {
                        break;
                    }
                }
                Log.i(TAG, "Background order monitoring thread stopped");
            }
        }, "KDS-Background-OrderMonitor");

        workerThread.setDaemon(true);
        workerThread.start();
    }

    private boolean isNetworkAvailable() {
        try {
            ConnectivityManager cm = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
            if (cm == null) return true;
            NetworkInfo activeNetwork = cm.getActiveNetworkInfo();
            return activeNetwork != null && activeNetwork.isConnected();
        } catch (Exception e) {
            return true;
        }
    }

    /**
     * Obtains or refreshes anonymous Firebase Auth ID token
     */
    private String getFirebaseAuthToken() {
        long now = System.currentTimeMillis();
        if (cachedIdToken != null && now < tokenExpiryTimeMs) {
            return cachedIdToken;
        }

        String apiKey = getFirebaseApiKey();
        if (apiKey.isEmpty()) return null;

        try {
            String authUrl = "https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=" + apiKey;
            URL url = new URL(authUrl);
            HttpURLConnection conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("POST");
            conn.setRequestProperty("Content-Type", "application/json");
            conn.setConnectTimeout(8000);
            conn.setReadTimeout(8000);
            conn.setDoOutput(true);

            String reqJson = "{\"returnSecureToken\":true}";
            try (OutputStream os = conn.getOutputStream()) {
                os.write(reqJson.getBytes(StandardCharsets.UTF_8));
            }

            int responseCode = conn.getResponseCode();
            if (responseCode == 200) {
                String resp = readStream(conn.getInputStream());
                org.json.JSONObject obj = new org.json.JSONObject(resp);
                cachedIdToken = obj.optString("idToken", null);
                long expiresInSeconds = obj.optLong("expiresIn", 3600);
                // Cache for slightly less than expiration time (e.g. 50 minutes)
                tokenExpiryTimeMs = now + (Math.max(300, expiresInSeconds - 300) * 1000L);
                return cachedIdToken;
            } else {
                Log.w(TAG, "Firebase Auth failed with HTTP code: " + responseCode);
            }
        } catch (Exception e) {
            Log.w(TAG, "Error authenticating with Firebase: " + e.getMessage());
        }
        return null;
    }

    /**
     * Queries Firestore for all currently WAITING items
     */
    private void checkWaitingOrders() {
        String token = getFirebaseAuthToken();
        if (token == null) return;

        String projectId = getFirestoreProjectId();
        if (projectId.isEmpty()) return;

        try {
            String queryUrl = "https://firestore.googleapis.com/v1/projects/" + projectId + "/databases/(default)/documents:runQuery";
            URL url = new URL(queryUrl);
            HttpURLConnection conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("POST");
            conn.setRequestProperty("Authorization", "Bearer " + token);
            conn.setRequestProperty("Content-Type", "application/json");
            conn.setConnectTimeout(8000);
            conn.setReadTimeout(8000);
            conn.setDoOutput(true);

            String queryBody = "{" +
                "\"structuredQuery\":{" +
                    "\"from\":[{\"collectionId\":\"kds_orders\"}]," +
                    "\"where\":{" +
                        "\"fieldFilter\":{" +
                            "\"field\":{\"fieldPath\":\"status\"}," +
                            "\"op\":\"EQUAL\"," +
                            "\"value\":{\"stringValue\":\"WAITING\"}" +
                        "}" +
                    "}" +
                "}" +
            "}";

            try (OutputStream os = conn.getOutputStream()) {
                os.write(queryBody.getBytes(StandardCharsets.UTF_8));
            }

            int responseCode = conn.getResponseCode();
            if (responseCode != 200) {
                if (responseCode == 401 || responseCode == 403) {
                    cachedIdToken = null; // force token refresh next cycle
                }
                return;
            }

            String resp = readStream(conn.getInputStream());
            org.json.JSONArray array = new org.json.JSONArray(resp);

            // Group waiting items by orderNumber
            Map<String, OrderSummary> ordersMap = new HashMap<>();

            for (int i = 0; i < array.length(); i++) {
                org.json.JSONObject item = array.getJSONObject(i);
                if (!item.has("document")) continue;
                org.json.JSONObject doc = item.getJSONObject("document");
                if (!doc.has("fields")) continue;
                org.json.JSONObject fields = doc.getJSONObject("fields");

                String docName = doc.optString("name", "");
                String docId = docName.contains("/") ? docName.substring(docName.lastIndexOf("/") + 1) : "";

                String orderNumber = getStringField(fields, "orderNumber");
                if (orderNumber == null || orderNumber.trim().isEmpty()) {
                    long basketId = getLongField(fields, "basketId");
                    orderNumber = basketId > 0 ? "VW" + basketId : "VW001";
                }
                orderNumber = formatDisplayOrderNumber(orderNumber);

                String customerName = getStringField(fields, "customerName");
                if (customerName == null || customerName.trim().isEmpty()) {
                    customerName = "Walk-in";
                }

                String itemName = getStringField(fields, "itemName");
                if (itemName == null) itemName = "Item";

                long qty = getLongField(fields, "quantity");
                if (qty <= 0) qty = 1;

                long sentTime = getLongField(fields, "sentToKDSAt");

                if (!ordersMap.containsKey(orderNumber)) {
                    ordersMap.put(orderNumber, new OrderSummary(orderNumber, customerName));
                }
                OrderSummary ordSummary = ordersMap.get(orderNumber);
                ordSummary.items.add(qty + "× " + itemName);
                String itemKey = docId.isEmpty() ? (itemName + "_" + qty) : docId;
                ordSummary.itemKeys.add(itemKey);
                if (sentTime > ordSummary.latestSentTime) {
                    ordSummary.latestSentTime = sentTime;
                }
            }

            // If initial seed on service boot: populate existing orders and items without alerting
            if (isInitialSeed) {
                for (Map.Entry<String, OrderSummary> entry : ordersMap.entrySet()) {
                    String ordNum = entry.getKey();
                    notifiedOrderKeys.add(ordNum);
                    Set<String> set = seenOrderItemsMap.computeIfAbsent(ordNum, k -> Collections.synchronizedSet(new HashSet<>()));
                    set.addAll(entry.getValue().itemKeys);
                }
                isInitialSeed = false;
                return;
            }

            // If app is currently visible/foreground, do not blast heads-up notifications
            // The React app in foreground will chime and show the order cards
            boolean isForeground = MainActivity.isActivityVisible;

            for (Map.Entry<String, OrderSummary> entry : ordersMap.entrySet()) {
                String ordNum = entry.getKey();
                OrderSummary order = entry.getValue();

                Set<String> prevItems = seenOrderItemsMap.get(ordNum);

                if (prevItems == null) {
                    // Case 1: Brand new order
                    Set<String> newSet = Collections.synchronizedSet(new HashSet<>(order.itemKeys));
                    seenOrderItemsMap.put(ordNum, newSet);
                    notifiedOrderKeys.add(ordNum);

                    if (!isForeground) {
                        sendOrderNotification(order, false, null);
                    }
                } else {
                    // Case 2: Existing order: check if additional food items were added
                    List<String> newlyAddedItems = new ArrayList<>();
                    for (int j = 0; j < order.items.size(); j++) {
                        String iKey = order.itemKeys.get(j);
                        String iDesc = order.items.get(j);
                        if (!prevItems.contains(iKey)) {
                            newlyAddedItems.add(iDesc);
                            prevItems.add(iKey);
                        }
                    }

                    if (!newlyAddedItems.isEmpty()) {
                        Log.i(TAG, "Order " + ordNum + " has " + newlyAddedItems.size() + " newly added items: " + newlyAddedItems);
                        if (!isForeground) {
                            sendOrderNotification(order, true, newlyAddedItems);
                        }
                    }
                }
            }

        } catch (Exception e) {
            Log.w(TAG, "Error checking waiting orders: " + e.getMessage());
        }
    }

    private void sendOrderNotification(OrderSummary order, boolean isUpdate, List<String> newlyAddedItems) {
        try {
            int notifId = Math.abs(order.orderNumber.hashCode()) % 1000000;
            if (notifId == 0) notifId = 12345;

            Intent openIntent = new Intent(this, MainActivity.class);
            openIntent.setAction("OPEN_KDS_ORDER");
            openIntent.putExtra("orderNumber", order.orderNumber);
            openIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);

            int pendingFlags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                pendingFlags |= PendingIntent.FLAG_IMMUTABLE;
            }
            PendingIntent pendingIntent = PendingIntent.getActivity(this, notifId, openIntent, pendingFlags);

            String title;
            String text;

            if (isUpdate && newlyAddedItems != null && !newlyAddedItems.isEmpty()) {
                title = "VINEWOOD — Order Updated";
                String addedSummary = String.join(", ", newlyAddedItems);
                text = "Order " + order.orderNumber + " updated • +" + addedSummary + " added. Tap to view.";
            } else {
                title = "VINEWOOD — New Order";
                String summary = String.join(", ", order.items);
                text = "New order " + order.orderNumber + " received • " + order.customerName + " (" + summary + "). Tap to view.";
            }

            Notification notification = new NotificationCompat.Builder(this, ALERT_CHANNEL_ID)
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle(title)
                .setContentText(text)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(text))
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setCategory(NotificationCompat.CATEGORY_EVENT)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setDefaults(Notification.DEFAULT_ALL)
                .setAutoCancel(true)
                .setContentIntent(pendingIntent)
                .build();

            NotificationManagerCompat manager = NotificationManagerCompat.from(this);
            manager.notify(notifId, notification);
            Log.i(TAG, "Fired background notification (" + (isUpdate ? "UPDATE" : "NEW") + ") for order: " + order.orderNumber);
        } catch (Exception e) {
            Log.e(TAG, "Error sending order notification", e);
        }
    }

    private static String getStringField(org.json.JSONObject fields, String key) {
        if (!fields.has(key)) return null;
        org.json.JSONObject f = fields.optJSONObject(key);
        if (f != null && f.has("stringValue")) {
            return f.optString("stringValue");
        }
        return null;
    }

    private static long getLongField(org.json.JSONObject fields, String key) {
        if (!fields.has(key)) return 0L;
        org.json.JSONObject f = fields.optJSONObject(key);
        if (f != null) {
            if (f.has("integerValue")) {
                try {
                    return Long.parseLong(f.optString("integerValue"));
                } catch (Exception ignored) {}
            }
        }
        return 0L;
    }

    private static String formatDisplayOrderNumber(String raw) {
        if (raw == null || raw.trim().isEmpty()) return "VW-001";
        String clean = raw.trim();
        if (clean.toUpperCase().startsWith("VW-")) return clean.toUpperCase();
        if (clean.toUpperCase().startsWith("VW")) {
            return "VW-" + clean.substring(2);
        }
        return "VW-" + clean;
    }

    public static String readStream(InputStream is) throws Exception {
        BufferedReader reader = new BufferedReader(new InputStreamReader(is, StandardCharsets.UTF_8));
        StringBuilder sb = new StringBuilder();
        String line;
        while ((line = reader.readLine()) != null) {
            sb.append(line);
        }
        reader.close();
        return sb.toString();
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        super.onTaskRemoved(rootIntent);
        // Reschedule self via AlarmManager if task is swiped away from recent apps
        try {
            Intent restartServiceIntent = new Intent(getApplicationContext(), KitchenBackgroundService.class);
            PendingIntent restartPendingIntent = PendingIntent.getService(
                getApplicationContext(),
                1,
                restartServiceIntent,
                Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0
            );
            AlarmManager alarmService = (AlarmManager) getApplicationContext().getSystemService(Context.ALARM_SERVICE);
            if (alarmService != null) {
                alarmService.set(
                    AlarmManager.ELAPSED_REALTIME_WAKEUP,
                    SystemClock.elapsedRealtime() + 1500,
                    restartPendingIntent
                );
            }
        } catch (Exception e) {
            Log.e(TAG, "Error scheduling restart on task removed", e);
        }
    }

    @Override
    public void onDestroy() {
        super.onDestroy();
        isRunning = false;
        if (workerThread != null) {
            workerThread.interrupt();
            workerThread = null;
        }
        try {
            if (wakeLock != null && wakeLock.isHeld()) {
                wakeLock.release();
                wakeLock = null;
            }
        } catch (Exception e) {
            Log.e(TAG, "Error releasing wake lock", e);
        }
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    private static class OrderSummary {
        String orderNumber;
        String customerName;
        List<String> items = new ArrayList<>();
        List<String> itemKeys = new ArrayList<>();
        long latestSentTime = 0L;

        OrderSummary(String orderNumber, String customerName) {
            this.orderNumber = orderNumber;
            this.customerName = customerName;
        }
    }
}
