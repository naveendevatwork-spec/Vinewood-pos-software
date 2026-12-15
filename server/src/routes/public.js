const express = require('express');
const router = express.Router();
const { getDb, get, all, run } = require('../db/database');
const { calculateSessionPrice } = require('../services/pricingEngine');

// GET public live status for a station by code (e.g. F1-01, PS5-01)
router.get('/station/:code', async (req, res) => {
  try {
    await getDb();
    const code = req.params.code;

    const station = get(`
      SELECT s.id, s.name, s.code, s.status, s.maintenance_status,
             svc.id as service_id, svc.name as service_name, svc.category, svc.icon, svc.color,
             svc.base_price, svc.base_duration_mins, svc.pricing_mode
      FROM stations s
      JOIN services svc ON s.service_id = svc.id
      WHERE s.code = ? AND s.is_archived = 0
    `, [code]);

    if (!station) {
      return res.status(404).json({ success: false, error: 'Station not found' });
    }

    // Shop branding details
    const shop = get(`
      SELECT trade_name, legal_name, phone, address_line1, city, upi_id, receipt_header_msg 
      FROM gst_settings 
      WHERE is_active = 1 
      ORDER BY id DESC LIMIT 1
    `) || {
      trade_name: 'VINEWOOD',
      legal_name: 'VINEWOOD Entertainment Club & Cafe',
      phone: '+91 98765 43210',
      address_line1: 'Indiranagar, 100ft Road',
      city: 'Bengaluru'
    };

    let sessionData = null;

    if (station.status === 'RUNNING' || station.status === 'PAUSED') {
      const activeSession = get(`
        SELECT es.*, c.name as customer_name
        FROM entertainment_sessions es
        LEFT JOIN customers c ON es.customer_id = c.id
        WHERE es.station_id = ? AND es.status IN ('RUNNING', 'PAUSED')
        ORDER BY es.id DESC LIMIT 1
      `, [station.id]);

      if (activeSession) {
        // Calculate running elapsed and charges
        const now = new Date();
        const start = new Date(activeSession.start_time);
        let totalElapsedSec = Math.floor((now - start) / 1000);
        let pauseSec = activeSession.pause_total_seconds || 0;

        if (activeSession.status === 'PAUSED' && activeSession.last_pause_start) {
          const currentPauseSec = Math.floor((now - new Date(activeSession.last_pause_start)) / 1000);
          pauseSec += currentPauseSec;
        }

        const billableSec = Math.max(0, totalElapsedSec - pauseSec);

        // Fetch attached addons
        const addons = all(`
          SELECT bi.name, bi.quantity, bi.unit_price, bi.total_amount
          FROM bill_items bi
          WHERE bi.reference_id = ? AND bi.item_type = 'ADDON'
        `, [activeSession.id]);

        // Fetch linked cafe snacks
        const snacks = all(`
          SELECT bi.name, bi.quantity, bi.unit_price, bi.total_amount
          FROM bill_items bi
          WHERE bi.reference_id = ? AND bi.item_type = 'CAFE'
        `, [activeSession.id]);

        sessionData = {
          sessionId: activeSession.id,
          customerName: activeSession.customer_name ? activeSession.customer_name.split(' ')[0] : 'Guest Gamer',
          startTime: activeSession.start_time,
          status: activeSession.status,
          elapsedSeconds: totalElapsedSec,
          pausedSeconds: pauseSec,
          billableSeconds: billableSec,
          basePrice: station.base_price,
          pricingMode: station.pricing_mode || 'PROPORTIONAL',
          baseDurationMins: station.base_duration_mins,
          addons,
          snacks
        };
      }
    }

    res.json({
      success: true,
      station: {
        id: station.id,
        name: station.name,
        code: station.code,
        status: station.status,
        serviceName: station.service_name,
        category: station.category,
        icon: station.icon,
        color: station.color,
        basePrice: station.base_price,
        baseDurationMins: station.base_duration_mins
      },
      shop,
      session: sessionData
    });
  } catch (err) {
    console.error('[PUBLIC STATION GET] Error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET public booking config (available services, operating hours)
router.get('/booking-config', async (req, res) => {
  try {
    await getDb();
    const services = all(`
      SELECT s.id, s.name, s.short_name, s.category, s.description, s.icon, s.color,
             s.base_price, s.base_duration_mins, s.pricing_mode,
             (SELECT COUNT(*) FROM stations st WHERE st.service_id = s.id AND st.is_archived = 0 AND st.status != 'OUT_OF_SERVICE') as station_count
      FROM services s
      WHERE s.is_active = 1 AND s.is_archived = 0
      ORDER BY s.display_order ASC, s.name ASC
    `);

    const shop = get(`
      SELECT trade_name, legal_name, phone, address_line1, city 
      FROM gst_settings 
      WHERE is_active = 1 
      ORDER BY id DESC LIMIT 1
    `);

    res.json({
      success: true,
      services,
      shop: shop || {
        trade_name: 'VINEWOOD',
        phone: '+91 98765 43210',
        operatingHours: '11:00 AM – 12:00 AM Midnight'
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST public booking from customer QR page
router.post('/booking', async (req, res) => {
  try {
    await getDb();
    const {
      customer_name,
      phone,
      service_id,
      reservation_date,
      start_time,
      duration_mins = 60,
      session_count = 1,
      guest_count = 1,
      notes = ''
    } = req.body;

    if (!customer_name || !phone || !service_id || !reservation_date || !start_time) {
      return res.status(400).json({
        success: false,
        error: 'Missing required booking fields: Customer Name, Phone, Service, Date, and Time are required'
      });
    }

    const sessionsNum = parseInt(session_count, 10) || 1;
    if (sessionsNum < 1) {
      return res.status(400).json({
        success: false,
        error: 'Number of sessions is mandatory and must be at least 1'
      });
    }

    // Capacity & Conflict Check: count available stations for this service
    const totalStationsRow = get(`
      SELECT COUNT(*) as count 
      FROM stations 
      WHERE service_id = ? AND is_archived = 0 AND status != 'OUT_OF_SERVICE'
    `, [service_id]);

    const totalStations = totalStationsRow ? totalStationsRow.count : 0;
    if (totalStations === 0) {
      return res.status(400).json({ success: false, error: 'No physical stations currently available for this service' });
    }

    // Check existing confirmed/reserved bookings for this service on that date and time
    const existingBookingsRow = get(`
      SELECT COALESCE(SUM(session_count), 0) as booked_sessions
      FROM reservations
      WHERE service_id = ? 
        AND reservation_date = ? 
        AND start_time = ?
        AND status IN ('RESERVED', 'CONFIRMED', 'CHECKED_IN')
    `, [service_id, reservation_date, start_time]);

    const alreadyBooked = existingBookingsRow ? existingBookingsRow.booked_sessions : 0;
    if (alreadyBooked + sessionsNum > totalStations) {
      return res.status(400).json({
        success: false,
        error: `Insufficient capacity: Only ${Math.max(0, totalStations - alreadyBooked)} station(s) available at ${start_time} on ${reservation_date}. Requested ${sessionsNum} session(s).`
      });
    }

    // Find or Quick-create customer
    let customer = get('SELECT id, name FROM customers WHERE phone = ?', [phone]);
    let customerId = customer ? customer.id : null;
    if (!customerId) {
      const custRes = run(`
        INSERT INTO customers (name, phone, notes)
        VALUES (?, ?, 'Registered via Public QR Booking')
      `, [customer_name, phone]);
      customerId = custRes.lastInsertRowid;
    }

    // Insert Reservation
    const result = run(`
      INSERT INTO reservations (
        customer_id, customer_name, phone, service_id,
        reservation_date, start_time, duration_mins, guest_count,
        session_count, status, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'CONFIRMED', ?)
    `, [
      customerId, customer_name, phone, service_id,
      reservation_date, start_time, Number(duration_mins) || 60,
      Number(guest_count) || 1, sessionsNum,
      notes ? `${notes} (Self-Booked via QR)` : 'Self-Booked via QR'
    ]);

    const bookingId = result.lastInsertRowid;
    const confirmationCode = `VW-BK-${String(bookingId).padStart(4, '0')}`;

    res.json({
      success: true,
      bookingId,
      confirmationCode,
      message: 'Booking confirmed successfully! See you at VINEWOOD.'
    });
  } catch (err) {
    console.error('[PUBLIC BOOKING CREATE] Error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
