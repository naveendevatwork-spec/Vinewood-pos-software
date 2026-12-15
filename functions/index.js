const { onDocumentWritten } = require("firebase-functions/v2/firestore");
const { logger } = require("firebase-functions");
const admin = require("firebase-admin");

admin.initializeApp();

/**
 * Triggered whenever an order item is created or updated in 'kds_orders'.
 * Automatically broadcasts a high-priority FCM notification to the 'kds_orders' topic.
 * Detects both brand new orders and additional items added to existing orders.
 */
exports.notifyKDSNewOrder = onDocumentWritten("kds_orders/{docId}", async (event) => {
  const snapshot = event.data;
  if (!snapshot) return;

  const afterData = snapshot.after ? snapshot.after.data() : null;
  const beforeData = snapshot.before ? snapshot.before.data() : null;

  // Only trigger for WAITING orders
  if (!afterData || afterData.status !== "WAITING") {
    return;
  }

  // If already was WAITING with the exact same quantity, skip duplicate trigger
  if (beforeData && beforeData.status === "WAITING" && beforeData.quantity === afterData.quantity) {
    return;
  }

  const orderNumber = afterData.orderNumber || (afterData.basketId ? `VW-${afterData.basketId}` : "VW-001");
  const customerName = afterData.customerName || "Walk-in";
  const itemName = afterData.itemName || "Item";
  const quantity = afterData.quantity || 1;
  const basketId = afterData.basketId;

  // Check if this is an additional item added to an existing order
  let isOrderUpdate = false;
  if (basketId) {
    try {
      const existingItemsSnap = await admin.firestore()
        .collection("kds_orders")
        .where("basketId", "==", basketId)
        .get();
      if (existingItemsSnap.size > 1 || beforeData) {
        isOrderUpdate = true;
      }
    } catch (e) {
      logger.warn("Could not check existing items for basket:", e);
    }
  }

  const title = isOrderUpdate ? "VINEWOOD — Order Updated" : "VINEWOOD — New Order";
  const body = isOrderUpdate
    ? `Order ${orderNumber} updated • +${quantity}× ${itemName} added. Tap to view.`
    : `New order ${orderNumber} received • ${customerName} (${quantity}× ${itemName}). Tap to view.`;

  logger.info(`Sending FCM notification (${isOrderUpdate ? 'UPDATE' : 'NEW'}): ${orderNumber} (${itemName})`);

  const message = {
    topic: "kds_orders",
    data: {
      orderNumber: String(orderNumber),
      customerName: String(customerName),
      items: `${quantity}× ${itemName}`,
      basketId: String(basketId || ""),
      eventType: isOrderUpdate ? "ORDER_UPDATED" : "NEW_ORDER",
      sentToKDSAt: String(afterData.sentToKDSAt || Date.now())
    },
    android: {
      priority: "high",
      notification: {
        title: title,
        body: body,
        channelId: "kds_new_orders",
        sound: "default",
        notificationPriority: "PRIORITY_HIGH",
        defaultSound: true,
        defaultVibrateTimings: true
      }
    }
  };

  try {
    const response = await admin.messaging().send(message);
    logger.info(`Successfully sent FCM message: ${response}`);
  } catch (error) {
    logger.error("Error sending FCM push notification:", error);
  }
});
