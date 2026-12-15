# Vinewood KDS — Firebase Cloud Functions

This directory contains the Firebase Cloud Function responsible for sending high-priority **Firebase Cloud Messaging (FCM)** push notifications to Vinewood Chef KDS Android devices whenever a new order is received.

## How it Works
1. When Vinewood POS finalizes an order, it writes the line items to Firestore `kds_orders/{docId}` with `status: "WAITING"`.
2. This Cloud Function (`notifyKDSNewOrder`) listens to Firestore writes.
3. It immediately broadcasts an FCM message to the topic `kds_orders`.
4. All registered Android Chef KDS devices receive the message via Google Play Services, even when:
   - The app is minimized or backgrounded
   - The app has been swiped out of Recent Apps
   - The phone is locked or in deep Doze mode

## Deployment Steps
1. Install Firebase CLI (if not already installed):
   ```bash
   npm install -g firebase-tools
   ```
2. Login to your Firebase account:
   ```bash
   firebase login
   ```
3. Set your active project:
   ```bash
   firebase use vinewood-pos
   ```
4. Deploy the Cloud Function:
   ```bash
   cd functions
   npm install
   firebase deploy --only functions
   ```
