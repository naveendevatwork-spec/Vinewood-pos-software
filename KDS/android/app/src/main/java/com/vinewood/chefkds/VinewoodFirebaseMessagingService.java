package com.vinewood.chefkds;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.util.Log;
import androidx.annotation.NonNull;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import com.google.firebase.messaging.FirebaseMessaging;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Map;

/**
 * VinewoodFirebaseMessagingService
 * 
 * Native Firebase Cloud Messaging (FCM) Service that receives high-priority
 * push notifications directly from Google Play Services even when:
 * - KDS is minimized
 * - KDS is in the background
 * - KDS has been swiped out of the recent apps screen
 * - The device has been locked or in deep Doze mode
 * 
 * Implements strict deduplication, Vinewood branding, and foreground suppression.
 */
public class VinewoodFirebaseMessagingService extends FirebaseMessagingService {

    private static final String TAG = "VinewoodFCM";
    public static final String ALERT_CHANNEL_ID = "kds_new_orders";
    private String getFirebaseApiKey() {
        int resId = getResources().getIdentifier("google_api_key", "string", getPackageName());
        return resId != 0 ? getString(resId) : "";
    }

    private String getFirestoreProjectId() {
        int resId = getResources().getIdentifier("project_id", "string", getPackageName());
        return resId != 0 ? getString(resId) : "";
    }

    @Override
    public void onNewToken(@NonNull String token) {
        super.onNewToken(token);
        Log.i(TAG, "New FCM Registration Token: " + token);

        // 1. Cache token locally
        SharedPreferences prefs = getSharedPreferences("vinewood_kds_prefs", Context.MODE_PRIVATE);
        prefs.edit().putString("fcm_token", token).apply();

        // 2. Automatically subscribe device to the global kitchen orders topic
        try {
            FirebaseMessaging.getInstance().subscribeToTopic("kds_orders")
                .addOnSuccessListener(aVoid -> Log.i(TAG, "Successfully subscribed to topic 'kds_orders'"))
                .addOnFailureListener(e -> Log.w(TAG, "Topic subscription error: " + e.getMessage()));
        } catch (Exception e) {
            Log.w(TAG, "Error subscribing to topic", e);
        }

        // 3. Register token in Firestore collection 'kds_device_tokens' asynchronously
        registerTokenInFirestore(token);
    }

    @Override
    public void onMessageReceived(@NonNull RemoteMessage remoteMessage) {
        super.onMessageReceived(remoteMessage);
        Log.i(TAG, "FCM message received from: " + remoteMessage.getFrom());

        // Extract order data from payload
        Map<String, String> data = remoteMessage.getData();
        String orderNumber = data.get("orderNumber");
        String customerName = data.get("customerName");
        String items = data.get("items");
        String eventType = data.get("eventType");

        boolean isUpdate = "ORDER_UPDATED".equalsIgnoreCase(eventType);

        // Fallback to notification payload if data payload is empty
        RemoteMessage.Notification notif = remoteMessage.getNotification();
        if (orderNumber == null || orderNumber.trim().isEmpty()) {
            if (notif != null && notif.getTitle() != null) {
                if (notif.getTitle().contains("Order Updated")) {
                    isUpdate = true;
                }
                orderNumber = notif.getTitle()
                    .replace("VINEWOOD — New Order", "")
                    .replace("VINEWOOD — Order Updated", "")
                    .replace("New Order –", "")
                    .replace("Order Updated –", "")
                    .trim();
            }
            if (orderNumber == null || orderNumber.trim().isEmpty()) {
                orderNumber = "New Order";
            }
        }
        orderNumber = formatDisplayOrderNumber(orderNumber);

        if (customerName == null || customerName.trim().isEmpty()) {
            customerName = "Walk-in";
        }
        if (items == null) items = "";

        // Record in deduplication set shared with background poller
        KitchenBackgroundService.markOrderNotified(orderNumber);

        // Check if KDS is currently actively open and visible to the chef
        if (MainActivity.isActivityVisible) {
            Log.i(TAG, "App is in foreground. Suppressing system notification for order: " + orderNumber);
            return;
        }

        // App is in background or closed -> display heads-up Android notification
        displayPushNotification(orderNumber, customerName, items, isUpdate);
    }

    private void displayPushNotification(String orderNumber, String customerName, String items, boolean isUpdate) {
        try {
            ensureNotificationChannel();

            int notifId = Math.abs(orderNumber.hashCode()) % 1000000;
            if (notifId == 0) notifId = 12345;

            Intent openIntent = new Intent(this, MainActivity.class);
            openIntent.setAction("OPEN_KDS_ORDER");
            openIntent.putExtra("orderNumber", orderNumber);
            openIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);

            int pendingFlags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                pendingFlags |= PendingIntent.FLAG_IMMUTABLE;
            }
            PendingIntent pendingIntent = PendingIntent.getActivity(this, notifId, openIntent, pendingFlags);

            String title = isUpdate ? "VINEWOOD — Order Updated" : "VINEWOOD — New Order";
            String body;
            if (isUpdate) {
                body = "Order " + orderNumber + " updated • +" + (items.isEmpty() ? "new item" : items) + " added. Tap to view.";
            } else {
                body = "New order " + orderNumber + " received • " + customerName + (items.isEmpty() ? "" : " (" + items + ")") + ". Tap to view.";
            }

            Notification notification = new NotificationCompat.Builder(this, ALERT_CHANNEL_ID)
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle(title)
                .setContentText(body)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setCategory(NotificationCompat.CATEGORY_EVENT)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setDefaults(Notification.DEFAULT_ALL)
                .setAutoCancel(true)
                .setContentIntent(pendingIntent)
                .build();

            NotificationManagerCompat manager = NotificationManagerCompat.from(this);
            manager.notify(notifId, notification);
            Log.i(TAG, "Fired FCM notification (" + (isUpdate ? "UPDATE" : "NEW") + ") for order: " + orderNumber);
        } catch (Exception e) {
            Log.e(TAG, "Error displaying push notification", e);
        }
    }

    private void ensureNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager == null) return;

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

    private void registerTokenInFirestore(final String token) {
        new Thread(() -> {
            String apiKey = getFirebaseApiKey();
            String projectId = getFirestoreProjectId();
            if (apiKey.isEmpty() || projectId.isEmpty()) return;

            try {
                // Anonymous auth
                String authUrl = "https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=" + apiKey;
                URL url = new URL(authUrl);
                HttpURLConnection conn = (HttpURLConnection) url.openConnection();
                conn.setRequestMethod("POST");
                conn.setRequestProperty("Content-Type", "application/json");
                conn.setConnectTimeout(8000);
                conn.setReadTimeout(8000);
                conn.setDoOutput(true);

                try (OutputStream os = conn.getOutputStream()) {
                    os.write("{\"returnSecureToken\":true}".getBytes(StandardCharsets.UTF_8));
                }

                if (conn.getResponseCode() == 200) {
                    String resp = KitchenBackgroundService.readStream(conn.getInputStream());
                    org.json.JSONObject authObj = new org.json.JSONObject(resp);
                    String idToken = authObj.optString("idToken", null);

                    if (idToken != null) {
                        String docUrl = "https://firestore.googleapis.com/v1/projects/" + projectId + "/databases/(default)/documents/kds_device_tokens/" + token.substring(0, Math.min(token.length(), 64));
                        URL setUrl = new URL(docUrl);
                        HttpURLConnection setConn = (HttpURLConnection) setUrl.openConnection();
                        setConn.setRequestMethod("PATCH");
                        setConn.setRequestProperty("Authorization", "Bearer " + idToken);
                        setConn.setRequestProperty("Content-Type", "application/json");
                        setConn.setConnectTimeout(8000);
                        setConn.setReadTimeout(8000);
                        setConn.setDoOutput(true);

                        String docBody = "{" +
                            "\"fields\":{" +
                                "\"token\":{\"stringValue\":\"" + token + "\"}," +
                                "\"platform\":{\"stringValue\":\"android\"}," +
                                "\"device\":{\"stringValue\":\"" + Build.MANUFACTURER + " " + Build.MODEL + "\"}," +
                                "\"updatedAt\":{\"integerValue\":\"" + System.currentTimeMillis() + "\"}" +
                            "}" +
                        "}";

                        try (OutputStream os = setConn.getOutputStream()) {
                            os.write(docBody.getBytes(StandardCharsets.UTF_8));
                        }
                        Log.i(TAG, "Registered FCM token in Firestore kds_device_tokens, HTTP " + setConn.getResponseCode());
                    }
                }
            } catch (Exception e) {
                Log.w(TAG, "Error registering token in Firestore: " + e.getMessage());
            }
        }).start();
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
}
