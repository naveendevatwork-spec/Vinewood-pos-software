package com.vinewood.chefkds;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Intent;
import android.graphics.Color;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.webkit.WebView;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import java.util.Locale;

public class MainActivity extends BridgeActivity {

    public static volatile boolean isActivityVisible = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // Allow edge-to-edge layout so the app background extends naturally
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);

        // Ensure status bar & navigation bar icons are light (white) on our dark background
        applyStatusBarIconsLight();

        // Native Android High-Importance Notification Channel for New Orders (Heads-up banner)
        createNewOrderNotificationChannel();

        // Start Persistent Kitchen Background Service for background order reception
        startKitchenBackgroundService();

        // Setup Firebase Cloud Messaging (FCM) for background push delivery
        setupFirebaseMessaging();

        // Handle possible order launch from notification intent
        handleOrderIntent(getIntent());

        // Listen for WindowInsets and dynamically inject safe area CSS variables into WebView
        ViewCompat.setOnApplyWindowInsetsListener(getWindow().getDecorView(), (view, windowInsets) -> {
            Insets insets = windowInsets.getInsets(
                WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
            );

            float density = getResources().getDisplayMetrics().density;
            if (density <= 0) density = 1.0f;

            int topDp = Math.round(insets.top / density);
            int bottomDp = Math.round(insets.bottom / density);
            int leftDp = Math.round(insets.left / density);
            int rightDp = Math.round(insets.right / density);

            WebView webView = getBridge() != null ? getBridge().getWebView() : null;
            if (webView != null) {
                String js = String.format(
                    Locale.US,
                    "(function(){" +
                    "document.documentElement.style.setProperty('--safe-area-inset-top', '%dpx');" +
                    "document.documentElement.style.setProperty('--safe-area-inset-bottom', '%dpx');" +
                    "document.documentElement.style.setProperty('--safe-area-inset-left', '%dpx');" +
                    "document.documentElement.style.setProperty('--safe-area-inset-right', '%dpx');" +
                    "})();",
                    topDp, bottomDp, leftDp, rightDp
                );
                webView.post(() -> webView.evaluateJavascript(js, null));
            }

            return windowInsets;
        });
    }

    private void createNewOrderNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            String channelId = "kds_new_orders";
            CharSequence name = "New Kitchen Orders";
            String description = "Alerts when new food orders are sent to the kitchen";
            int importance = NotificationManager.IMPORTANCE_HIGH;

            NotificationChannel channel = new NotificationChannel(channelId, name, importance);
            channel.setDescription(description);
            channel.enableVibration(true);
            channel.setVibrationPattern(new long[]{0, 300, 150, 300});
            channel.enableLights(true);
            channel.setLightColor(Color.parseColor("#84353F"));
            channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);

            Uri defaultSoundUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
            AudioAttributes audioAttributes = new AudioAttributes.Builder()
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                .build();
            channel.setSound(defaultSoundUri, audioAttributes);

            NotificationManager notificationManager = getSystemService(NotificationManager.class);
            if (notificationManager != null) {
                notificationManager.createNotificationChannel(channel);
            }
        }
    }

    private void startKitchenBackgroundService() {
        try {
            Intent serviceIntent = new Intent(this, KitchenBackgroundService.class);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                startForegroundService(serviceIntent);
            } else {
                startService(serviceIntent);
            }
        } catch (Exception e) {
            e.printStackTrace();
        }
    }

    private void applyStatusBarIconsLight() {
        WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        if (controller != null) {
            // false = light (white) text/icons for dark status bar
            controller.setAppearanceLightStatusBars(false);
            controller.setAppearanceLightNavigationBars(false);
        }
        getWindow().setStatusBarColor(Color.TRANSPARENT);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            getWindow().setNavigationBarColor(Color.parseColor("#140205"));
        }
    }

    @Override
    public void onPause() {
        super.onPause();
        isActivityVisible = false;
        applyStatusBarIconsLight();
        // Crucial: keep WebView timers active in the background so Firestore listeners and sockets don't freeze
        WebView webView = getBridge() != null ? getBridge().getWebView() : null;
        if (webView != null) {
            webView.resumeTimers();
        }
    }

    @Override
    public void onResume() {
        super.onResume();
        isActivityVisible = true;
        applyStatusBarIconsLight();
        WebView webView = getBridge() != null ? getBridge().getWebView() : null;
        if (webView != null) {
            webView.resumeTimers();
        }
        handleOrderIntent(getIntent());
    }

    @Override
    public void onDestroy() {
        super.onDestroy();
        isActivityVisible = false;
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleOrderIntent(intent);
    }

    private void handleOrderIntent(Intent intent) {
        if (intent != null && intent.hasExtra("orderNumber")) {
            String orderNum = intent.getStringExtra("orderNumber");
            intent.removeExtra("orderNumber");
            if (orderNum != null && !orderNum.trim().isEmpty()) {
                WebView webView = getBridge() != null ? getBridge().getWebView() : null;
                if (webView != null) {
                    String js = String.format("window.__KDS_SELECT_ORDER && window.__KDS_SELECT_ORDER('%s');", orderNum.trim());
                    webView.postDelayed(() -> webView.evaluateJavascript(js, null), 300);
                }
            }
        }
    }

    private void setupFirebaseMessaging() {
        try {
            if (com.google.firebase.FirebaseApp.getApps(this).isEmpty()) {
                com.google.firebase.FirebaseApp.initializeApp(this);
            }

            com.google.firebase.messaging.FirebaseMessaging.getInstance().subscribeToTopic("kds_orders")
                .addOnSuccessListener(aVoid -> android.util.Log.i("MainActivity", "Subscribed to FCM topic kds_orders"))
                .addOnFailureListener(e -> android.util.Log.w("MainActivity", "Failed to subscribe to FCM topic: " + e.getMessage()));

            com.google.firebase.messaging.FirebaseMessaging.getInstance().getToken()
                .addOnSuccessListener(token -> {
                    android.util.Log.i("MainActivity", "FCM Device Token: " + token);
                });
        } catch (Exception e) {
            android.util.Log.w("MainActivity", "FCM setup notice: " + e.getMessage());
        }
    }
}
