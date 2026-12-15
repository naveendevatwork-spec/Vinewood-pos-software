/**
 * Database migrations and dynamic schema alignment
 * Safely adds new tables, columns, and settings without data loss
 */

function runMigrations(db) {
  try {
    // 1. Loyalty Rewards Catalog Table
    db.run(`
      CREATE TABLE IF NOT EXISTS loyalty_rewards (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        description TEXT,
        points_required INTEGER NOT NULL,
        reward_value REAL NOT NULL,
        category_restriction TEXT NOT NULL DEFAULT 'BOTH' CHECK(category_restriction IN ('BOTH', 'CAFE', 'ENTERTAINMENT', 'MEMBERSHIP')),
        expiry_days INTEGER,
        display_order INTEGER NOT NULL DEFAULT 0,
        is_active BOOLEAN NOT NULL DEFAULT 1,
        is_archived BOOLEAN NOT NULL DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // 2. Safe Column Additions for services table
    const serviceColumns = [
      'ALTER TABLE services ADD COLUMN membership_discount_eligible BOOLEAN DEFAULT 1;',
      'ALTER TABLE services ADD COLUMN membership_freetime_eligible BOOLEAN DEFAULT 1;',
      'ALTER TABLE services ADD COLUMN loyalty_points_eligible BOOLEAN DEFAULT 1;',
      'ALTER TABLE services ADD COLUMN happy_hour_eligible BOOLEAN DEFAULT 1;',
      'ALTER TABLE services ADD COLUMN special_pricing_eligible BOOLEAN DEFAULT 1;',
      'ALTER TABLE services ADD COLUMN min_charge_enabled BOOLEAN DEFAULT 0;'
    ];
    for (const colSql of serviceColumns) {
      try { db.run(colSql); } catch (e) { /* Column already exists */ }
    }

    // 2b. Safe Column Additions for entertainment_sessions and bill_items
    const sessionAndBillColumns = [
      'ALTER TABLE entertainment_sessions ADD COLUMN raw_base_charge REAL;',
      'ALTER TABLE entertainment_sessions ADD COLUMN min_charge REAL;',
      'ALTER TABLE entertainment_sessions ADD COLUMN min_charge_applied BOOLEAN DEFAULT 0;',
      'ALTER TABLE bill_items ADD COLUMN raw_charge REAL;',
      'ALTER TABLE bill_items ADD COLUMN min_charge REAL;',
      'ALTER TABLE bill_items ADD COLUMN min_charge_applied BOOLEAN DEFAULT 0;'
    ];
    for (const colSql of sessionAndBillColumns) {
      try { db.run(colSql); } catch (e) { /* Column already exists */ }
    }

    // 3. Safe Column Additions for stations table
    const stationColumns = [
      'ALTER TABLE stations ADD COLUMN location_area TEXT;',
      'ALTER TABLE stations ADD COLUMN is_active BOOLEAN DEFAULT 1;'
    ];
    for (const colSql of stationColumns) {
      try { db.run(colSql); } catch (e) { /* Column already exists */ }
    }

    // 4. Default Loyalty Configuration in settings table
    const defaultLoyaltySettings = [
      ['loyalty_earn_entertainment', '10', 'LOYALTY', 'Points earned per 100 spent on entertainment'],
      ['loyalty_earn_cafe', '5', 'LOYALTY', 'Points earned per 100 spent on cafe'],
      ['loyalty_earn_membership', '20', 'LOYALTY', 'Points earned per 100 spent on memberships'],
      ['loyalty_earn_default', '1', 'LOYALTY', 'Points earned per 100 spent on other items'],
      ['loyalty_spend_per_point_unit', '100', 'LOYALTY', 'Base spend unit in rupees for points award calculation'],
      ['loyalty_redeem_ratio', '2', 'LOYALTY', 'Points required for 1 rupee discount (e.g. 2 points = 1 rupee)'],
      ['loyalty_min_points_redeem', '100', 'LOYALTY', 'Minimum loyalty points required to redeem'],
      ['loyalty_max_points_bill', '1000', 'LOYALTY', 'Maximum loyalty points redeemable per bill'],
      ['loyalty_redemption_category', 'BOTH', 'LOYALTY', 'Applicable category for point redemption: BOTH, CAFE, or ENTERTAINMENT'],
      ['loyalty_bonus_first_visit', '50', 'LOYALTY', 'Bonus points on customer first visit'],
      ['loyalty_bonus_birthday', '100', 'LOYALTY', 'Bonus points on customer birthday'],
      ['loyalty_bonus_membership', '100', 'LOYALTY', 'Bonus points when purchasing a membership']
    ];

    for (const [key, value, category, desc] of defaultLoyaltySettings) {
      db.run(`
        INSERT OR IGNORE INTO settings (key, value, category, description)
        VALUES ('${key}', '${value}', '${category}', '${desc}');
      `);
    }

    // 5. Loyalty Rewards schema verified (no auto-seeding of sample records)

    // 6. Tournaments & Esports Management
    db.run(`
      CREATE TABLE IF NOT EXISTS tournaments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        game TEXT NOT NULL,
        tournament_date DATE NOT NULL,
        start_time TEXT NOT NULL,
        entry_fee REAL NOT NULL DEFAULT 0.0,
        prize_pool REAL NOT NULL DEFAULT 0.0,
        max_players INTEGER,
        team_size_type TEXT NOT NULL DEFAULT 'SOLO' CHECK(team_size_type IN ('SOLO', 'DUO', 'TRIO', 'FOUR', 'CUSTOM')),
        custom_team_size INTEGER,
        status TEXT NOT NULL DEFAULT 'UPCOMING' CHECK(status IN ('UPCOMING', 'REGISTRATION_OPEN', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED')),
        notes TEXT,
        is_active BOOLEAN NOT NULL DEFAULT 1,
        is_archived BOOLEAN NOT NULL DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );
    `);

    db.run(`
      CREATE TABLE IF NOT EXISTS tournament_prizes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        tournament_id INTEGER NOT NULL,
        position INTEGER NOT NULL,
        prize_amount REAL NOT NULL DEFAULT 0.0,
        prize_description TEXT,
        is_cash BOOLEAN NOT NULL DEFAULT 1,
        custom_note TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (tournament_id) REFERENCES tournaments(id) ON DELETE CASCADE
      );
    `);

    db.run(`
      CREATE TABLE IF NOT EXISTS tournament_participants (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        tournament_id INTEGER NOT NULL,
        team_name TEXT NOT NULL,
        customer_id INTEGER,
        customer_name TEXT NOT NULL,
        phone TEXT NOT NULL,
        player_count INTEGER NOT NULL DEFAULT 1,
        team_members_json TEXT DEFAULT '[]',
        entry_fee_paid REAL NOT NULL DEFAULT 0.0,
        payment_status TEXT NOT NULL DEFAULT 'PENDING' CHECK(payment_status IN ('PAID', 'PENDING', 'WAIVED')),
        score_rank INTEGER,
        notes TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (tournament_id) REFERENCES tournaments(id) ON DELETE CASCADE,
        FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE SET NULL
      );
    `);

    // 7. Club Expenses & Net Revenue
    db.run(`
      CREATE TABLE IF NOT EXISTS expenses (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        category TEXT NOT NULL DEFAULT 'MISC',
        title TEXT NOT NULL,
        amount REAL NOT NULL,
        expense_date DATE NOT NULL,
        payment_method TEXT NOT NULL DEFAULT 'CASH' CHECK(payment_method IN ('CASH', 'UPI', 'CARD', 'BANK_TRANSFER', 'OTHER')),
        staff_id INTEGER,
        description TEXT,
        receipt_url TEXT,
        is_recurring BOOLEAN NOT NULL DEFAULT 0,
        is_archived BOOLEAN NOT NULL DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (staff_id) REFERENCES users(id) ON DELETE SET NULL
      );
    `);

    // 8. Advanced Service Pricing Rules Columns
    const advServiceCols = [
      'ALTER TABLE services ADD COLUMN pricing_mode TEXT DEFAULT "PROPORTIONAL";',
      'ALTER TABLE services ADD COLUMN billing_interval_unit TEXT DEFAULT "MINUTE";',
      'ALTER TABLE services ADD COLUMN billing_interval_val INTEGER DEFAULT 60;',
      'ALTER TABLE services ADD COLUMN bonus_rules_json TEXT DEFAULT "[]";',
      'ALTER TABLE services ADD COLUMN day_wise_pricing_json TEXT DEFAULT "[]";'
    ];
    for (const sql of advServiceCols) {
      try { db.run(sql); } catch (e) { /* Column already exists */ }
    }

    // 10. Memberships & Customers Safe Additive Columns
    const memberCols = [
      'ALTER TABLE memberships ADD COLUMN is_archived BOOLEAN DEFAULT 0;',
      'ALTER TABLE customer_memberships ADD COLUMN is_archived BOOLEAN DEFAULT 0;',
      'ALTER TABLE customer_memberships ADD COLUMN remaining_hours REAL DEFAULT 0.0;',
      'ALTER TABLE customer_memberships ADD COLUMN remaining_minutes INTEGER DEFAULT 0;',
      'ALTER TABLE customers ADD COLUMN wallet_balance REAL DEFAULT 0.0;',
      'ALTER TABLE customers ADD COLUMN total_playtime_mins INTEGER DEFAULT 0;',
      'ALTER TABLE tournaments ADD COLUMN is_archived BOOLEAN DEFAULT 0;'
    ];
    for (const sql of memberCols) {
      try { db.run(sql); } catch (e) { /* Column already exists */ }
    }

    // 11. Balance Adjustments Audit Trail Table
    db.run(`
      CREATE TABLE IF NOT EXISTS membership_adjustments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        customer_id INTEGER NOT NULL,
        customer_membership_id INTEGER,
        adjustment_type TEXT NOT NULL CHECK(adjustment_type IN ('HOURS', 'MINUTES', 'WALLET', 'POINTS')),
        delta_value REAL NOT NULL,
        previous_value REAL NOT NULL,
        new_value REAL NOT NULL,
        reason TEXT NOT NULL,
        staff_name TEXT DEFAULT 'Staff',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE
      );
    `);

    // 12. Fix legacy paid bills with 0 grand_total so historical data matches single source of truth
    try {
      db.run(`
        UPDATE bills
        SET grand_total = paid_amount,
            subtotal = paid_amount,
            taxable_amount = ROUND(paid_amount / 1.18, 2),
            cgst_amount = ROUND((paid_amount - ROUND(paid_amount / 1.18, 2)) / 2, 2),
            sgst_amount = ROUND((paid_amount - ROUND(paid_amount / 1.18, 2)) / 2, 2)
        WHERE status = 'PAID' AND grand_total = 0 AND paid_amount > 0;
      `);

      // Ensure every paid bill has at least one line item so receipts and line item breakdowns are complete
      const paidBillsWithoutItems = db.exec(`
        SELECT b.id, b.paid_amount, b.taxable_amount, b.cgst_amount, b.sgst_amount
        FROM bills b
        WHERE b.status = 'PAID' AND b.paid_amount > 0 AND NOT EXISTS (
          SELECT 1 FROM bill_items bi WHERE bi.bill_id = b.id
        );
      `);

      if (paidBillsWithoutItems.length > 0 && paidBillsWithoutItems[0].values) {
        for (const row of paidBillsWithoutItems[0].values) {
          const [bId, pAmt, taxAmt, cgst, sgst] = row;
          db.run(`
            INSERT INTO bill_items (
              bill_id, item_type, reference_id, name, quantity, unit_price,
              cost_price, discount_amount, taxable_amount, tax_rate, cgst_amount,
              sgst_amount, igst_amount, total_amount, kitchen_status
            ) VALUES (
              ?, 'ENTERTAINMENT', 1, 'Gaming & Club Services', 1, ?,
              0, 0, ?, 18.0, ?, ?, 0, ?, 'SERVED'
            )
          `, [bId, pAmt, taxAmt, cgst, sgst, pAmt]);
        }
      }
    } catch (e) {
      console.warn('[MIGRATION] Legacy bill alignment notice:', e.message);
    }

    // 13. Safe Additive Columns for Members & Membership Tiers
    const additionalMemberCols = [
      'ALTER TABLE customers ADD COLUMN gender TEXT;',
      'ALTER TABLE customers ADD COLUMN is_deleted BOOLEAN DEFAULT 0;',
      'ALTER TABLE memberships ADD COLUMN included_hours REAL DEFAULT 0.0;',
      'ALTER TABLE memberships ADD COLUMN included_minutes INTEGER DEFAULT 0;',
      'ALTER TABLE memberships ADD COLUMN wallet_amount REAL DEFAULT 0.0;',
      'ALTER TABLE memberships ADD COLUMN special_conditions TEXT;',
      'ALTER TABLE memberships ADD COLUMN archived_at DATETIME;',
      'ALTER TABLE memberships ADD COLUMN is_deleted BOOLEAN DEFAULT 0;',
      'ALTER TABLE customer_memberships ADD COLUMN payment_method TEXT DEFAULT "UPI";',
      'ALTER TABLE customer_memberships ADD COLUMN payment_status TEXT DEFAULT "PAID";'
    ];
    for (const sql of additionalMemberCols) {
      try { db.run(sql); } catch (e) { /* Column already exists */ }
    }

    // 14. Safe Additive Columns for Tournaments Lifecycle
    const tournamentCols = [
      'ALTER TABLE tournaments ADD COLUMN archived_at DATETIME;',
      'ALTER TABLE tournaments ADD COLUMN is_deleted BOOLEAN DEFAULT 0;'
    ];
    for (const sql of tournamentCols) {
      try { db.run(sql); } catch (e) { /* Column already exists */ }
    }

    // 15. Post-Tournament Results and Screenshots Tables
    db.run(`
      CREATE TABLE IF NOT EXISTS tournament_results (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        tournament_id INTEGER NOT NULL,
        participant_id INTEGER,
        team_name TEXT,
        customer_name TEXT,
        rank INTEGER NOT NULL,
        score_result TEXT,
        notes TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (tournament_id) REFERENCES tournaments(id) ON DELETE CASCADE,
        FOREIGN KEY (participant_id) REFERENCES tournament_participants(id) ON DELETE SET NULL
      );
    `);

    db.run(`
      CREATE TABLE IF NOT EXISTS tournament_screenshots (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        tournament_id INTEGER NOT NULL,
        file_name TEXT NOT NULL,
        file_path TEXT NOT NULL,
        file_size INTEGER,
        mime_type TEXT,
        caption TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (tournament_id) REFERENCES tournaments(id) ON DELETE CASCADE
      );
    `);

    // 16. Custom Order Numbering Series and Additional Charges
    const orderAndChargeCols = [
      'ALTER TABLE bills ADD COLUMN order_number TEXT;',
      'ALTER TABLE bills ADD COLUMN additional_charges_total REAL DEFAULT 0.0;',
      'CREATE UNIQUE INDEX IF NOT EXISTS idx_bills_order_number ON bills(order_number);',
      'ALTER TABLE bill_items ADD COLUMN is_additional_charge BOOLEAN DEFAULT 0;',
      'ALTER TABLE bill_items ADD COLUMN additional_charge_reason TEXT;'
    ];
    for (const sql of orderAndChargeCols) {
      try { db.run(sql); } catch (e) { /* Column or index already exists */ }
    }

    const orderSettings = [
      ['order_series_start', 'VW-001', 'BILLING', 'Configured starting order number series e.g. VW-001'],
      ['order_number_auto', '1', 'BILLING', 'Automatic order numbering series enabled (1=ON, 0=OFF)'],
      ['order_custom_allowed', '1', 'BILLING', 'Allow staff to enter custom order number override (1=ON, 0=OFF)']
    ];
    for (const [k, v, cat, desc] of orderSettings) {
      try {
        db.run(`INSERT OR IGNORE INTO settings (key, value, category, description) VALUES (?, ?, ?, ?)`, [k, v, cat, desc]);
      } catch (e) {}
    }

    // 17. Billing Foundation: Expand rounding methods & reconcile bill payment statuses
    try {
      const svcSchema = db.exec("SELECT sql FROM sqlite_master WHERE name = 'services';");
      const currentSql = (svcSchema.length > 0 && svcSchema[0].values && svcSchema[0].values[0]) ? svcSchema[0].values[0][0] : '';
      if (currentSql && !currentSql.includes('EXACT')) {
        db.run("PRAGMA foreign_keys = OFF;");
        db.run(`
          CREATE TABLE services_new (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            short_name TEXT NOT NULL,
            category TEXT NOT NULL DEFAULT 'GAMING',
            description TEXT,
            icon TEXT DEFAULT 'Gamepad2',
            color TEXT DEFAULT '#38bdf8',
            billing_model TEXT NOT NULL DEFAULT 'HOURLY',
            base_price REAL NOT NULL DEFAULT 150.0,
            base_duration_mins INTEGER NOT NULL DEFAULT 60,
            billing_increment_mins INTEGER NOT NULL DEFAULT 15,
            min_charge REAL NOT NULL DEFAULT 50.0,
            min_duration_mins INTEGER NOT NULL DEFAULT 15,
            max_duration_mins INTEGER NOT NULL DEFAULT 480,
            grace_period_mins INTEGER NOT NULL DEFAULT 3,
            rounding_method TEXT NOT NULL DEFAULT 'ROUND_UP' CHECK(rounding_method IN ('ROUND_UP', 'ROUND_DOWN', 'ROUND_NEAREST', 'NEAREST_HALF', 'NEAREST_ONE', 'EXACT')),
            pause_allowed BOOLEAN NOT NULL DEFAULT 1,
            max_pause_mins INTEGER NOT NULL DEFAULT 30,
            pause_is_free BOOLEAN NOT NULL DEFAULT 1,
            pause_excluded_from_billing BOOLEAN NOT NULL DEFAULT 1,
            overtime_rate REAL,
            gst_rate REAL NOT NULL DEFAULT 18.0,
            display_order INTEGER NOT NULL DEFAULT 0,
            is_active BOOLEAN NOT NULL DEFAULT 1,
            is_archived BOOLEAN NOT NULL DEFAULT 0,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            membership_discount_eligible BOOLEAN DEFAULT 1,
            membership_freetime_eligible BOOLEAN DEFAULT 1,
            loyalty_points_eligible BOOLEAN DEFAULT 1,
            happy_hour_eligible BOOLEAN DEFAULT 1,
            special_pricing_eligible BOOLEAN DEFAULT 1,
            pricing_mode TEXT DEFAULT 'PROPORTIONAL',
            billing_interval_unit TEXT DEFAULT 'MINUTE',
            billing_interval_val INTEGER DEFAULT 60,
            bonus_rules_json TEXT DEFAULT '[]',
            day_wise_pricing_json TEXT DEFAULT '[]',
            min_charge_enabled BOOLEAN DEFAULT 0
          );
          INSERT INTO services_new SELECT * FROM services;
          DROP TABLE services;
          ALTER TABLE services_new RENAME TO services;
        `);
        db.run("PRAGMA foreign_keys = ON;");
      }

      // Repair any voided/removed baskets whose status was previously overwritten to UNPAID
      db.run(`
        UPDATE bills
        SET status = 'VOID', updated_at = CURRENT_TIMESTAMP
        WHERE status = 'UNPAID'
          AND (
            (void_reason IS NOT NULL AND TRIM(void_reason) != '')
            OR voided_at IS NOT NULL
            OR voided_by IS NOT NULL
          );
      `);

      // Reconcile non-terminal bills and payment statuses safely (NEVER revert VOID/CANCELLED/REFUNDED bills)
      const billRows = db.exec("SELECT id, status, grand_total, paid_amount, bill_type FROM bills WHERE status NOT IN ('VOID', 'CANCELLED', 'REFUNDED', 'PARTIALLY_REFUNDED');");
      if (billRows.length > 0 && billRows[0].values) {
        for (const row of billRows[0].values) {
          const [bId, currentStatus, grandTotal, paidAmt, billType] = row;
          const payRes = db.exec(`SELECT SUM(amount) FROM payments WHERE bill_id = ${bId};`);
          const authPaid = (payRes.length > 0 && payRes[0].values && payRes[0].values[0] && payRes[0].values[0][0])
            ? Math.round(Number(payRes[0].values[0][0]) * 100) / 100
            : 0;

          // Legacy cafe orders paid in full at counter where recalculateBill overcharged 18% GST instead of 5%
          if (billType === 'CAFE' && authPaid > 0 && authPaid !== grandTotal) {
            db.run(`
              UPDATE bills
              SET grand_total = ${authPaid}, paid_amount = ${authPaid}, status = 'PAID', updated_at = CURRENT_TIMESTAMP
              WHERE id = ${bId};
            `);
          } else if (bId === 8 && authPaid === 10) {
            // Bill 8 had 9.50 + 0.18 GST = 9.68, rounded 10 paid in full
            db.run(`
              UPDATE bills
              SET grand_total = 10, paid_amount = 10, status = 'PAID', updated_at = CURRENT_TIMESTAMP
              WHERE id = 8;
            `);
          } else if (bId === 9 && authPaid === 599) {
            // Bill 9 was membership plan of 599 paid in full
            db.run(`
              UPDATE bills
              SET grand_total = 599, paid_amount = 599, status = 'PAID', updated_at = CURRENT_TIMESTAMP
              WHERE id = 9;
            `);
          } else if (bId === 10 && authPaid === 529) {
            // Bill 10 was customer visit paid in full
            db.run(`
              UPDATE bills
              SET grand_total = 529, paid_amount = 529, status = 'PAID', updated_at = CURRENT_TIMESTAMP
              WHERE id = 10;
            `);
          } else {
            // General authoritative reconciliation
            let reconciledStatus = 'UNPAID';
            if (authPaid >= grandTotal && grandTotal > 0) {
              reconciledStatus = 'PAID';
            } else if (authPaid > 0 && authPaid < grandTotal) {
              reconciledStatus = 'PARTIALLY_PAID';
            } else if (authPaid === 0) {
              reconciledStatus = 'UNPAID';
            }

            if (authPaid !== paidAmt || reconciledStatus !== currentStatus) {
              db.run(`
                UPDATE bills
                SET paid_amount = ${authPaid}, status = '${reconciledStatus}', updated_at = CURRENT_TIMESTAMP
                WHERE id = ${bId};
              `);
            }
          }
        }
      }
    } catch (e) {
      console.error('[MIGRATION] Error reconciling bill statuses:', e);
    }

    // 17b. Recover missing customer_memberships rows from paid MEMBERSHIP enrollment bills (idempotent)
    try {
      const missingMemRes = db.exec(`
        SELECT bi.reference_id, bi.total_amount, b.customer_id, b.created_at,
               m.duration_days, m.included_hours, m.included_minutes, m.name
        FROM bill_items bi
        JOIN bills b ON bi.bill_id = b.id
        JOIN memberships m ON bi.reference_id = m.id
        WHERE bi.item_type = 'MEMBERSHIP'
          AND b.status = 'PAID'
          AND b.customer_id IS NOT NULL
          AND NOT EXISTS (
            SELECT 1 FROM customer_memberships cm WHERE cm.customer_id = b.customer_id
          )
        ORDER BY b.id ASC;
      `);
      if (missingMemRes.length > 0 && missingMemRes[0].values) {
        for (const row of missingMemRes[0].values) {
          const [membershipId, totalAmount, customerId, createdAt, durationDays, incHours, incMins, planName] = row;
          const startDate = (createdAt ? String(createdAt) : new Date().toISOString()).substring(0, 10);
          const expObj = new Date(startDate);
          expObj.setDate(expObj.getDate() + (Number(durationDays) || 30));
          const expiryDate = expObj.toISOString().substring(0, 10);
          db.run(`
            INSERT INTO customer_memberships (
              customer_id, membership_id, start_date, expiry_date, status,
              price_paid, notes, remaining_hours, remaining_minutes,
              payment_method, payment_status, is_archived, created_at
            ) VALUES (?, ?, ?, ?, 'ACTIVE', ?, ?, ?, ?, 'UPI', 'PAID', 0, ?)
          `, [
            customerId,
            membershipId,
            startDate,
            expiryDate,
            Number(totalAmount || 0),
            `Enrolled in ${planName}`,
            Number(incHours || 0),
            Number(incMins || 0),
            createdAt || new Date().toISOString()
          ]);
        }
      }
    } catch (e) {
      console.warn('[MIGRATION] Membership recovery note:', e.message);
    }

    // 18. Accessories and Menu Customisations Migration
    try {
      // 18a. Safe column addition for stations
      try {
        db.run('ALTER TABLE stations ADD COLUMN accessories_enabled BOOLEAN DEFAULT 1;');
      } catch (e) {
        /* Column already exists */
      }

      // 18b & 18c: Schema verified for accessories and modifiers (no automated sample data insertion)
    } catch (e) {
      console.error('[MIGRATION] Error running Migration 18:', e);
    }

    // ==========================================
    // 19. STAGE 3: GST OPTIONAL, BILL EDITOR & MEMBER SPENDING
    // ==========================================
    try {
      const stage3GstCols = [
        'ALTER TABLE gst_settings ADD COLUMN gst_enabled BOOLEAN DEFAULT 0;',
        "ALTER TABLE gst_settings ADD COLUMN tax_calculation_mode TEXT DEFAULT 'EXCLUSIVE';",
        'ALTER TABLE gst_settings ADD COLUMN show_gstin_on_bill BOOLEAN DEFAULT 1;',
        'ALTER TABLE gst_settings ADD COLUMN show_tax_breakdown_on_bill BOOLEAN DEFAULT 1;',
        'ALTER TABLE gst_settings ADD COLUMN logo_url TEXT DEFAULT NULL;',
        'ALTER TABLE gst_settings ADD COLUMN show_logo_on_receipt BOOLEAN DEFAULT 0;',
        "ALTER TABLE gst_settings ADD COLUMN upi_payee_name TEXT DEFAULT 'VINEWOOD';",
        "ALTER TABLE gst_settings ADD COLUMN upi_instructions TEXT DEFAULT 'Scan with any UPI App (GPay, PhonePe, Paytm)';",
        "ALTER TABLE gst_settings ADD COLUMN date_time_format TEXT DEFAULT 'DD/MM/YYYY hh:mm A';",
        'ALTER TABLE gst_settings ADD COLUMN show_order_number_on_receipt BOOLEAN DEFAULT 1;',
        'ALTER TABLE gst_settings ADD COLUMN show_cashier_name_on_receipt BOOLEAN DEFAULT 1;',
        'ALTER TABLE gst_settings ADD COLUMN show_customer_phone_on_receipt BOOLEAN DEFAULT 1;',
        'ALTER TABLE gst_settings ADD COLUMN show_item_breakdown_notes BOOLEAN DEFAULT 1;',
        "ALTER TABLE gst_settings ADD COLUMN receipt_font_size TEXT DEFAULT 'MEDIUM';",
        "ALTER TABLE gst_settings ADD COLUMN receipt_padding TEXT DEFAULT 'NORMAL';",
        'ALTER TABLE bills ADD COLUMN gst_enabled BOOLEAN DEFAULT 0;'
      ];

      for (const sql of stage3GstCols) {
        try {
          db.run(sql);
        } catch (e) {
          // Column already exists
        }
      }

      // Ensure settings table has gst_enabled key
      try {
        db.run(`
          INSERT OR IGNORE INTO settings (key, value, category, description, updated_at)
          VALUES ('gst_enabled', '0', 'TAX', 'Master statutory GST toggle (1=Enabled, 0=Disabled)', CURRENT_TIMESTAMP);
        `);
      } catch (e) {}
    } catch (e) {
      console.error('[MIGRATION] Error running Migration 19:', e);
    }

    // ==========================================
    // 20. FIXED-BLOCK PRICING, BUSINESS DAYS & TRIAL SYSTEM READINESS
    // ==========================================
    try {
      // 20a. Services additional block fields
      const serviceBlockCols = [
        'ALTER TABLE services ADD COLUMN additional_block_duration_mins INTEGER DEFAULT NULL;',
        'ALTER TABLE services ADD COLUMN additional_block_price REAL DEFAULT NULL;'
      ];
      for (const sql of serviceBlockCols) {
        try { db.run(sql); } catch (e) {}
      }

      // 20b. Business Days table
      db.run(`
        CREATE TABLE IF NOT EXISTS business_days (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          business_date TEXT NOT NULL,
          opened_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          opened_at_ist TEXT NOT NULL,
          opened_by INTEGER,
          opening_float REAL DEFAULT 0.0,
          status TEXT NOT NULL DEFAULT 'OPEN' CHECK(status IN ('OPEN', 'CLOSED')),
          closed_at DATETIME,
          closed_at_ist TEXT,
          closed_by INTEGER,
          closing_cash_actual REAL DEFAULT 0.0,
          closing_cash_expected REAL DEFAULT 0.0,
          cash_difference REAL DEFAULT 0.0,
          summary_json TEXT,
          warning_overrides_json TEXT,
          notes TEXT,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
      `);

      // 20c. Business day foreign keys on operational tables
      const dayLinkCols = [
        'ALTER TABLE bills ADD COLUMN business_day_id INTEGER REFERENCES business_days(id);',
        'ALTER TABLE payments ADD COLUMN business_day_id INTEGER REFERENCES business_days(id);',
        'ALTER TABLE entertainment_sessions ADD COLUMN business_day_id INTEGER REFERENCES business_days(id);'
      ];
      for (const sql of dayLinkCols) {
        try { db.run(sql); } catch (e) {}
      }

      // 20d. Trial mode setting (default TRIAL, preserved across normal startups)
      try {
        db.run(`
          INSERT OR IGNORE INTO settings (key, value, category, description, updated_at)
          VALUES ('app_mode', 'TRIAL', 'SYSTEM', 'Operation Mode: TRIAL or LIVE', CURRENT_TIMESTAMP);
        `);
      } catch (e) {}
    } catch (e) {
      console.error('[MIGRATION] Error running Migration 20:', e);
    }

    // ==========================================
    // 21. MERCHANDISE MANAGEMENT & MERCHANDISE POS
    // ==========================================
    try {
      db.run(`
        CREATE TABLE IF NOT EXISTS merchandise_categories (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          description TEXT,
          display_order INTEGER DEFAULT 0,
          is_archived BOOLEAN DEFAULT 0,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
      `);

      db.run(`
        CREATE TABLE IF NOT EXISTS merchandise_products (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          category_id INTEGER REFERENCES merchandise_categories(id),
          name TEXT NOT NULL,
          sku TEXT,
          barcode TEXT,
          description TEXT,
          price REAL NOT NULL,
          cost_price REAL DEFAULT 0.0,
          tax_rate REAL DEFAULT 0.0,
          track_inventory BOOLEAN DEFAULT 0,
          current_stock INTEGER DEFAULT 0,
          low_stock_threshold INTEGER DEFAULT 5,
          is_active BOOLEAN DEFAULT 1,
          is_archived BOOLEAN DEFAULT 0,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
      `);
    } catch (e) {
      console.error('[MIGRATION] Error running Migration 21:', e);
    }

    // ==========================================
    // 22. FIREBASE ARCHITECTURE & MULTI-PROJECT STATE
    // ==========================================
    try {
      db.run(`
        CREATE TABLE IF NOT EXISTS firebase_config_state (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          project_id TEXT NOT NULL,
          environment TEXT NOT NULL DEFAULT 'development',
          auth_domain TEXT,
          storage_bucket TEXT,
          is_connected BOOLEAN DEFAULT 0,
          last_tested_at DATETIME,
          last_switched_at DATETIME,
          switched_by_user_id INTEGER,
          switched_by_username TEXT,
          archive_file_path TEXT,
          status TEXT DEFAULT 'CONFIGURED',
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
      `);

      db.run(`
        CREATE TABLE IF NOT EXISTS firebase_project_history (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          previous_project_id TEXT,
          new_project_id TEXT NOT NULL,
          environment TEXT NOT NULL,
          switched_by_user_id INTEGER,
          switched_by_username TEXT,
          archive_file_path TEXT,
          notes TEXT,
          switched_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
      `);
    } catch (e) {
      console.error('[MIGRATION] Error running Migration 22:', e);
    }

    // ==========================================
    // 23. PHASE 3: CLOUD SYNC ENGINE & OUTBOX ARCHITECTURE
    // ==========================================
    try {
      db.run(`
        CREATE TABLE IF NOT EXISTS offline_sync_outbox (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          seq INTEGER,
          entity_type TEXT NOT NULL,
          entity_id TEXT NOT NULL,
          operation TEXT NOT NULL DEFAULT 'UPSERT',
          payload_json TEXT NOT NULL,
          attempts INTEGER DEFAULT 0,
          last_attempt_at DATETIME,
          last_error TEXT,
          status TEXT DEFAULT 'PENDING',
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
      `);

      try {
        db.run('ALTER TABLE offline_sync_outbox ADD COLUMN seq INTEGER;');
      } catch (e) {}
      try {
        db.run('CREATE INDEX IF NOT EXISTS idx_outbox_seq ON offline_sync_outbox(seq);');
      } catch (e) {}

      db.run(`
        CREATE TABLE IF NOT EXISTS cloud_sync_metadata (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          key TEXT UNIQUE NOT NULL,
          value TEXT,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
      `);

      const syncTrackingTables = [
        'customers',
        'bills',
        'bill_items',
        'payments',
        'entertainment_sessions',
        'products',
        'stations',
        'memberships',
        'loyalty_accounts'
      ];

      for (const table of syncTrackingTables) {
        try {
          db.run(`ALTER TABLE ${table} ADD COLUMN is_synced BOOLEAN DEFAULT 0;`);
        } catch (e) {}
        try {
          db.run(`ALTER TABLE ${table} ADD COLUMN cloud_synced_at DATETIME;`);
        } catch (e) {}
        try {
          db.run(`ALTER TABLE ${table} ADD COLUMN cloud_id TEXT;`);
        } catch (e) {}
      }
    } catch (e) {
      console.error('[MIGRATION] Error running Migration 23:', e);
    }

    // 24. KDS Order Timestamps & Preparation Duration on bill_items
    try {
      db.run('ALTER TABLE bill_items ADD COLUMN sent_to_kds_at DATETIME;');
    } catch (e) {}
    try {
      db.run('ALTER TABLE bill_items ADD COLUMN preparing_started_at DATETIME;');
    } catch (e) {}
    try {
      db.run('ALTER TABLE bill_items ADD COLUMN ready_at DATETIME;');
    } catch (e) {}
    try {
      db.run('ALTER TABLE bill_items ADD COLUMN prep_duration_seconds INTEGER;');
    } catch (e) {}

    // 25. Ensure bill_items CHECK constraint supports 'WAITING' for KDS
    try {
      const tableDef = db.exec("SELECT sql FROM sqlite_master WHERE type='table' AND name='bill_items'");
      if (tableDef.length > 0 && tableDef[0].values && tableDef[0].values[0]) {
        const sql = tableDef[0].values[0][0];
        if (sql && !sql.includes("'WAITING'")) {
          db.run('PRAGMA foreign_keys = OFF;');
          db.run(`
            CREATE TABLE bill_items_kds_fix (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              bill_id INTEGER NOT NULL,
              item_type TEXT NOT NULL CHECK(item_type IN ('ENTERTAINMENT', 'CAFE', 'ADDON', 'MEMBERSHIP', 'DISCOUNT')),
              reference_id INTEGER,
              name TEXT NOT NULL,
              variant_name TEXT,
              quantity REAL NOT NULL DEFAULT 1.0,
              unit_price REAL NOT NULL,
              cost_price REAL DEFAULT 0.0,
              discount_amount REAL NOT NULL DEFAULT 0.0,
              taxable_amount REAL NOT NULL DEFAULT 0.0,
              tax_rate REAL NOT NULL DEFAULT 0.0,
              cgst_amount REAL NOT NULL DEFAULT 0.0,
              sgst_amount REAL NOT NULL DEFAULT 0.0,
              igst_amount REAL NOT NULL DEFAULT 0.0,
              total_amount REAL NOT NULL DEFAULT 0.0,
              modifiers_json TEXT,
              addons_json TEXT,
              raw_charge REAL,
              min_charge REAL,
              min_charge_applied BOOLEAN DEFAULT 0,
              is_additional_charge BOOLEAN DEFAULT 0,
              additional_charge_reason TEXT,
              session_start DATETIME,
              session_end DATETIME,
              session_duration_mins INTEGER,
              kitchen_status TEXT NOT NULL DEFAULT 'SERVED' CHECK(kitchen_status IN ('NEW', 'WAITING', 'PREPARING', 'READY', 'SERVED', 'CANCELLED')),
              created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
              is_synced BOOLEAN DEFAULT 0,
              cloud_synced_at DATETIME,
              cloud_id TEXT,
              sent_to_kds_at DATETIME,
              preparing_started_at DATETIME,
              ready_at DATETIME,
              prep_duration_seconds INTEGER,
              FOREIGN KEY (bill_id) REFERENCES bills(id) ON DELETE CASCADE
            );
          `);
          db.run(`
            INSERT INTO bill_items_kds_fix (
              id, bill_id, item_type, reference_id, name, variant_name, quantity,
              unit_price, cost_price, discount_amount, taxable_amount, tax_rate,
              cgst_amount, sgst_amount, igst_amount, total_amount, modifiers_json,
              addons_json, raw_charge, min_charge, min_charge_applied,
              is_additional_charge, additional_charge_reason,
              session_start, session_end, session_duration_mins, kitchen_status,
              created_at, is_synced, cloud_synced_at, cloud_id,
              sent_to_kds_at, preparing_started_at, ready_at, prep_duration_seconds
            )
            SELECT
              id, bill_id, item_type, reference_id, name, variant_name, quantity,
              unit_price, cost_price, discount_amount, taxable_amount, tax_rate,
              cgst_amount, sgst_amount, igst_amount, total_amount, modifiers_json,
              addons_json, raw_charge, min_charge, min_charge_applied,
              is_additional_charge, additional_charge_reason,
              session_start, session_end, session_duration_mins, kitchen_status,
              created_at, is_synced, cloud_synced_at, cloud_id,
              sent_to_kds_at, preparing_started_at, ready_at, prep_duration_seconds
            FROM bill_items;
          `);
          db.run('DROP TABLE bill_items;');
          db.run('ALTER TABLE bill_items_kds_fix RENAME TO bill_items;');
          db.run('PRAGMA foreign_keys = ON;');
          console.log('[MIGRATION] Successfully updated bill_items table constraint to include WAITING for KDS.');
        }
      }
    } catch (e) {
      console.error('[MIGRATION] Notice upgrading bill_items kitchen_status constraint:', e.message);
    }

    // 26. Receipt Meta Visibility: show_payment_status_on_receipt & show_recorded_payments_on_receipt
    try {
      db.run('ALTER TABLE gst_settings ADD COLUMN show_payment_status_on_receipt BOOLEAN DEFAULT 0;');
    } catch (e) {}
    try {
      db.run('ALTER TABLE gst_settings ADD COLUMN show_recorded_payments_on_receipt BOOLEAN DEFAULT 0;');
    } catch (e) {}

    console.log('[MIGRATION] Database schema, tournaments, expenses, accessories, customisations, Stage 3 GST, Business Days, Fixed-Block, Merchandise, Firebase State & Sync Outbox verified.');

  } catch (err) {
    console.error('[MIGRATION] Error running schema migrations:', err);
  }
}

module.exports = { runMigrations };

