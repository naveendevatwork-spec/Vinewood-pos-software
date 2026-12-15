const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const { getDb, all, run, exec, forceSave } = require('./database');

async function seedDatabase(isReset = false) {
  console.log('[SEED] Initializing database...');
  const db = await getDb();

  const schemaPath = path.resolve(__dirname, 'schema.sql');
  const schemaSql = fs.readFileSync(schemaPath, 'utf8');

  if (isReset) {
    console.log('[SEED] Resetting database tables...');
    const tables = [
      'audit_logs', 'day_closings', 'waitlist', 'reservations', 'refunds',
      'payments', 'entertainment_sessions', 'bill_items', 'bills', 'cafe_tables',
      'coupons', 'loyalty_rules', 'loyalty_transactions', 'loyalty_accounts',
      'membership_benefit_ledger', 'customer_memberships', 'membership_service_benefits',
      'memberships', 'customers', 'stock_transactions', 'inventory', 'modifiers',
      'product_modifier_groups', 'modifier_groups', 'product_variants', 'products',
      'cafe_categories', 'holidays_calendar', 'happy_hours', 'service_pricing_rules',
      'service_addons', 'stations', 'services', 'users', 'role_permissions',
      'permissions', 'roles', 'gst_settings', 'settings'
    ];
    for (const tbl of tables) {
      try {
        db.run(`DROP TABLE IF EXISTS ${tbl};`);
      } catch (e) {
        // ignore
      }
    }
  }

  // Execute schema
  db.run(schemaSql);
  console.log('[SEED] Schema applied successfully.');

  // Check if already seeded
  const existingUsers = all('SELECT count(*) as count FROM users');
  if (existingUsers[0].count > 0 && !isReset) {
    console.log('[SEED] Database already has records. Skipping default seed.');
    return;
  }

  console.log('[SEED] Inserting default seed data...');

  // 1. Settings
  const settingsData = [
    ['app_name', 'VINEWOOD POS & Management System', 'SYSTEM', 'Venue application title'],
    ['currency_symbol', '₹', 'SYSTEM', 'Default currency symbol'],
    ['currency_code', 'INR', 'SYSTEM', 'Currency standard ISO code'],
    ['timezone', 'Asia/Kolkata', 'SYSTEM', 'Venue time zone'],
    ['setup_wizard_completed', '1', 'SYSTEM', 'Flag indicating if initial onboarding is done'],
    ['demo_data_loaded', '1', 'SYSTEM', 'Indicates demo records are loaded'],
    ['allow_guest_billing', '1', 'POS', 'Permit walk-in transactions without phone number'],
    ['enforce_day_closing', '1', 'POS', 'Prompt for day closing before starting next day']
  ];
  for (const [k, v, cat, desc] of settingsData) {
    run('INSERT OR REPLACE INTO settings (key, value, category, description) VALUES (?, ?, ?, ?)', [k, v, cat, desc]);
  }

  // 2. GST Settings
  run(`
    INSERT INTO gst_settings (
      legal_name, trade_name, gstin, phone, email, address_line1, city, state, state_code,
      invoice_prefix, next_invoice_seq, default_entertainment_gst_rate, default_cafe_gst_rate,
      tax_inclusive, receipt_header_msg, receipt_footer_msg, upi_id, upi_qr_enabled, receipt_paper_size
    ) VALUES (
      'VINEWOOD ENTERTAINMENT LLP',
      'VINEWOOD Entertainment & Café',
      '29AAAAA0000A1Z5',
      '+91 98765 43210',
      'billing@vinewood.com',
      '104 Brigade Road, Ashok Nagar',
      'Bengaluru',
      'Karnataka',
      '29',
      'VW-2026-',
      1001,
      18.0,
      5.0,
      0,
      'Welcome to VINEWOOD — Gaming, Lounge & Café',
      'Thank you for visiting! Tag us on Instagram @vinewood.arena',
      'vinewood@upi',
      1,
      '80mm'
    )
  `);

  // 3. Roles
  const roles = [
    ['OWNER', 'Business Owner', 'Full system access and financial controls', 1],
    ['MANAGER', 'Operations Manager', 'Full POS, pricing review, day closing and reports access', 1],
    ['CASHIER', 'Cashier / Billing Staff', 'Front-desk POS, session management, bills and payments', 1],
    ['STAFF', 'Floor Staff', 'Station status check and basic customer assistance', 1]
  ];
  for (const [name, dname, desc, isSys] of roles) {
    run('INSERT INTO roles (name, display_name, description, is_system) VALUES (?, ?, ?, ?)', [name, dname, desc, isSys]);
  }

  // 4. Permissions
  const permissionsList = [
    ['pos.view', 'POS', 'View POS Screens', 'Access POS terminal'],
    ['pos.create_bill', 'POS', 'Create Bills', 'Generate new customer bills'],
    ['pos.take_payment', 'POS', 'Collect Payment', 'Process payments and receipts'],
    ['pos.apply_discount', 'POS', 'Apply Discount', 'Apply manual discounts to bills'],
    ['pos.refund', 'POS', 'Issue Refunds', 'Process customer refunds'],
    ['pos.void_bill', 'POS', 'Void Bill', 'Cancel or void active/paid bills'],
    ['timer.start', 'Timer', 'Start Session', 'Start entertainment station timers'],
    ['timer.pause', 'Timer', 'Pause/Resume', 'Control timer pause states'],
    ['timer.stop', 'Timer', 'Stop Session', 'End entertainment timers'],
    ['timer.transfer', 'Timer', 'Transfer Station', 'Move session between stations'],
    ['services.manage', 'Entertainment', 'Configure Services', 'Edit entertainment catalog'],
    ['cafe.manage', 'Cafe', 'Manage Cafe', 'Edit cafe products, menu and modifiers'],
    ['inventory.manage', 'Inventory', 'Manage Stock', 'Stock adjustments and counts'],
    ['memberships.manage', 'Memberships', 'Manage Memberships', 'Add plans and manage members'],
    ['loyalty.manage', 'Loyalty', 'Manage Loyalty', 'Adjust points and configure rules'],
    ['reports.view', 'Reports', 'View Analytics', 'View sales and utilization reports'],
    ['day_closing.manage', 'Register', 'Day Closing', 'Perform end-of-day register reconciliation'],
    ['settings.manage', 'Settings', 'System Settings', 'Edit venue configuration and GST'],
    ['users.manage', 'Users', 'Manage Staff', 'Create and manage user accounts']
  ];
  for (const [code, mod, name, desc] of permissionsList) {
    run('INSERT INTO permissions (code, module, name, description) VALUES (?, ?, ?, ?)', [code, mod, name, desc]);
  }

  // Assign all permissions to OWNER & MANAGER; POS permissions to CASHIER
  const allPerms = all('SELECT id, code FROM permissions');
  const ownerRole = all("SELECT id FROM roles WHERE name = 'OWNER'")[0].id;
  const managerRole = all("SELECT id FROM roles WHERE name = 'MANAGER'")[0].id;
  const cashierRole = all("SELECT id FROM roles WHERE name = 'CASHIER'")[0].id;
  const staffRole = all("SELECT id FROM roles WHERE name = 'STAFF'")[0].id;

  for (const p of allPerms) {
    run('INSERT INTO role_permissions (role_id, permission_id) VALUES (?, ?)', [ownerRole, p.id]);
    if (p.code !== 'users.manage' && p.code !== 'settings.manage') {
      run('INSERT INTO role_permissions (role_id, permission_id) VALUES (?, ?)', [managerRole, p.id]);
    }
    if (p.code.startsWith('pos.') || p.code.startsWith('timer.')) {
      run('INSERT INTO role_permissions (role_id, permission_id) VALUES (?, ?)', [cashierRole, p.id]);
    }
    if (p.code === 'pos.view' || p.code === 'timer.start' || p.code === 'timer.pause') {
      run('INSERT INTO role_permissions (role_id, permission_id) VALUES (?, ?)', [staffRole, p.id]);
    }
  }

  // 5. Users
  const passwordHash = bcrypt.hashSync('admin123', 10);
  const managerHash = bcrypt.hashSync('manager123', 10);
  const cashierHash = bcrypt.hashSync('cashier123', 10);
  const staffHash = bcrypt.hashSync('staff123', 10);

  run(`
    INSERT INTO users (name, username, email, phone, password_hash, role_id, status)
    VALUES
      ('Super Administrator', 'admin', 'admin@vinewood.com', '+919900011111', ?, ?, 'ACTIVE'),
      ('Operations Manager', 'manager', 'manager@vinewood.com', '+919900022222', ?, ?, 'ACTIVE'),
      ('Frontdesk Cashier', 'cashier', 'cashier@vinewood.com', '+919900033333', ?, ?, 'ACTIVE'),
      ('Floor Associate', 'staff', 'staff@vinewood.com', '+919900044444', ?, ?, 'ACTIVE')
  `, [passwordHash, ownerRole, managerHash, managerRole, cashierHash, cashierRole, staffHash, staffRole]);

  // 6. Entertainment Services
  const servicesList = [
    {
      name: 'PlayStation 5 Lounge',
      short_name: 'PS5 Gaming',
      category: 'GAMING',
      description: '4K Ultra-HD gaming lounge with PS Plus Extra library and wireless DualSense controllers',
      icon: 'Gamepad2',
      color: '#38bdf8',
      billing_model: 'HOURLY',
      base_price: 150.0,
      base_duration_mins: 60,
      billing_increment_mins: 15,
      min_charge: 50.0,
      min_duration_mins: 15,
      max_duration_mins: 480,
      grace_period_mins: 3,
      rounding_method: 'ROUND_UP',
      overtime_rate: 150.0,
      gst_rate: 18.0,
      display_order: 1,
      stations: [
        { name: 'PS5 Station #1', code: 'PS5-01' },
        { name: 'PS5 Station #2', code: 'PS5-02' }
      ],
      addons: [
        { name: 'Extra DualSense Controller', price: 50.0, pricing_type: 'PER_SESSION', default_qty: 1, max_qty: 3 },
        { name: 'Pulse 3D Wireless Headset', price: 30.0, pricing_type: 'PER_SESSION', default_qty: 1, max_qty: 2 },
        { name: 'DualSense Edge Pro Controller', price: 100.0, pricing_type: 'PER_SESSION', default_qty: 1, max_qty: 2 }
      ]
    },
    {
      name: 'Championship Billiards / Pool',
      short_name: 'Billiards',
      category: 'POOL',
      description: 'Standard 9ft slate pool tables with imported felt and tournament-grade cues',
      icon: 'CircleDot',
      color: '#10b981',
      billing_model: 'HOURLY',
      base_price: 300.0,
      base_duration_mins: 60,
      billing_increment_mins: 15,
      min_charge: 100.0,
      min_duration_mins: 15,
      max_duration_mins: 360,
      grace_period_mins: 3,
      rounding_method: 'ROUND_UP',
      overtime_rate: 300.0,
      gst_rate: 18.0,
      display_order: 2,
      stations: [
        { name: 'Pool Table #1', code: 'POOL-01' },
        { name: 'Pool Table #2', code: 'POOL-02' }
      ],
      addons: [
        { name: 'Premium Carbon Cue Upgrade', price: 50.0, pricing_type: 'PER_SESSION', default_qty: 1, max_qty: 2 },
        { name: 'Extra Player Charge', price: 50.0, pricing_type: 'PER_SESSION', default_qty: 1, max_qty: 4 }
      ]
    },
    {
      name: 'Direct-Drive Racing Simulator',
      short_name: 'Racing Sim',
      category: 'SIMULATOR',
      description: 'Full-motion hydraulic racing cockpit with triple monitors and Fanatec force-feedback wheel',
      icon: 'Gauge',
      color: '#f59e0b',
      billing_model: 'HOURLY',
      base_price: 250.0,
      base_duration_mins: 30,
      billing_increment_mins: 15,
      min_charge: 150.0,
      min_duration_mins: 15,
      max_duration_mins: 180,
      grace_period_mins: 2,
      rounding_method: 'ROUND_UP',
      overtime_rate: 500.0,
      gst_rate: 18.0,
      display_order: 3,
      stations: [
        { name: 'Sim Rig #1 (F1 Cockpit)', code: 'SIM-01' }
      ],
      addons: [
        { name: 'VR Headset Experience', price: 100.0, pricing_type: 'PER_SESSION', default_qty: 1, max_qty: 1 }
      ]
    },
    {
      name: 'Precision F1 RC Supertrack',
      short_name: 'F1 RC Track',
      category: 'RC',
      description: '1:10 scale high-speed indoor asphalt circuit with electronic lap-timing telemetry',
      icon: 'Car',
      color: '#ef4444',
      billing_model: 'PER_15_MIN',
      base_price: 99.0,
      base_duration_mins: 10,
      billing_increment_mins: 5,
      min_charge: 99.0,
      min_duration_mins: 10,
      max_duration_mins: 60,
      grace_period_mins: 1,
      rounding_method: 'ROUND_UP',
      overtime_rate: 120.0,
      gst_rate: 18.0,
      display_order: 4,
      stations: [
        { name: 'F1 RC Car #1 (Red Bull)', code: 'F1-01' },
        { name: 'F1 RC Car #2 (Ferrari)', code: 'F1-02' }
      ],
      addons: [
        { name: 'Fast-Charge Spare LiPo Battery', price: 40.0, pricing_type: 'PER_SESSION', default_qty: 1, max_qty: 2 }
      ]
    },
    {
      name: 'Off-Road RC Mud & Boulder Arena',
      short_name: 'Off-road RC',
      category: 'RC',
      description: 'Extreme suspension crawler track with obstacle bridges, water splash, and climbs',
      icon: 'Truck',
      color: '#8b5cf6',
      billing_model: 'PER_15_MIN',
      base_price: 149.0,
      base_duration_mins: 15,
      billing_increment_mins: 5,
      min_charge: 149.0,
      min_duration_mins: 15,
      max_duration_mins: 60,
      grace_period_mins: 2,
      rounding_method: 'ROUND_UP',
      overtime_rate: 180.0,
      gst_rate: 18.0,
      display_order: 5,
      stations: [
        { name: 'Off-Road Crawler #1 (Bronco)', code: 'RC-01' },
        { name: 'Off-Road Crawler #2 (Defender)', code: 'RC-02' }
      ],
      addons: [
        { name: 'Spotter Action Camera Rig', price: 50.0, pricing_type: 'PER_SESSION', default_qty: 1, max_qty: 1 }
      ]
    }
  ];

  for (const s of servicesList) {
    const sResult = run(`
      INSERT INTO services (
        name, short_name, category, description, icon, color, billing_model,
        base_price, base_duration_mins, billing_increment_mins, min_charge,
        min_duration_mins, max_duration_mins, grace_period_mins, rounding_method,
        overtime_rate, gst_rate, display_order, is_active
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `, [
      s.name, s.short_name, s.category, s.description, s.icon, s.color, s.billing_model,
      s.base_price, s.base_duration_mins, s.billing_increment_mins, s.min_charge,
      s.min_duration_mins, s.max_duration_mins, s.grace_period_mins, s.rounding_method,
      s.overtime_rate, s.gst_rate, s.display_order
    ]);

    const serviceId = sResult.lastInsertRowid;

    // Add stations
    let stIdx = 1;
    for (const st of s.stations) {
      run(`
        INSERT INTO stations (service_id, name, code, status, display_order)
        VALUES (?, ?, ?, 'AVAILABLE', ?)
      `, [serviceId, st.name, st.code, stIdx++]);
    }

    // Add addons
    for (const add of s.addons) {
      run(`
        INSERT INTO service_addons (service_id, name, price, pricing_type, default_qty, max_qty, is_active)
        VALUES (?, ?, ?, ?, ?, ?, 1)
      `, [serviceId, add.name, add.price, add.pricing_type, add.default_qty, add.max_qty]);
    }
  }

  // 7. Happy Hour
  run(`
    INSERT INTO happy_hours (
      name, description, days_of_week, start_time, end_time, service_id,
      discount_type, discount_value, priority, is_active
    ) VALUES (
      'Weekday Afternoon Rush',
      '20% off all gaming & pool from 2 PM to 5 PM Monday through Friday',
      'Mon,Tue,Wed,Thu,Fri',
      '14:00',
      '17:00',
      NULL,
      'PERCENTAGE',
      20.0,
      5,
      1
    )
  `);

  // 8. Holidays Calendar
  run(`
    INSERT INTO holidays_calendar (name, event_date, pricing_type, multiplier, description, is_active)
    VALUES
      ('Independence Day Festival', '2026-08-15', 'SPECIAL_MULTIPLIER', 1.2, 'National holiday weekend pricing', 1),
      ('Vinewood Anniversary Celebration', '2026-10-02', 'SPECIAL_MULTIPLIER', 1.15, 'Grand venue anniversary event', 1)
  `);

  // 9. Cafe Categories
  const cafeCategories = [
    { name: 'Hot Beverages', description: 'Freshly brewed espresso & artisan teas', icon: 'Coffee', kitchen_station: 'BAR', display_order: 1 },
    { name: 'Cold Brews & Shakes', description: 'Chilled coffees, thick shakes & smoothies', icon: 'CupSoda', kitchen_station: 'BAR', display_order: 2 },
    { name: 'Artisan Fries', description: 'Crispy golden potato fries with gourmet toppings', icon: 'UtensilsCrossed', kitchen_station: 'KITCHEN', display_order: 3 },
    { name: 'Sandwiches & Bites', description: 'Toasted gourmet panini and grilled club sandwiches', icon: 'Sandwich', kitchen_station: 'KITCHEN', display_order: 4 },
    { name: 'Chilled Drinks', description: 'Aerated soft drinks, tonics and mineral water', icon: 'Wine', kitchen_station: 'BAR', display_order: 5 }
  ];

  const catMap = {};
  for (const c of cafeCategories) {
    const res = run(`
      INSERT INTO cafe_categories (name, description, icon, kitchen_station, display_order, is_active)
      VALUES (?, ?, ?, ?, ?, 1)
    `, [c.name, c.description, c.icon, c.kitchen_station, c.display_order]);
    catMap[c.name] = res.lastInsertRowid;
  }

  // 10. Modifier Groups & Modifiers
  // Sugar Group
  const sugarGroupRes = run(`
    INSERT INTO modifier_groups (name, description, selection_type, min_selections, max_selections, is_mandatory, display_order)
    VALUES ('Sugar Level', 'Select sweetness preference', 'SINGLE', 1, 1, 1, 1)
  `);
  const sugarGroupId = sugarGroupRes.lastInsertRowid;
  const sugarOptions = [
    ['No Sugar', 0, 1, 0],
    ['Less Sugar', 0, 0, 0],
    ['Normal Sugar', 0, 0, 1], // default
    ['Extra Sugar', 0, 0, 0]
  ];
  for (const [name, price, isDef, disp] of sugarOptions) {
    run('INSERT INTO modifiers (group_id, name, price, is_default, display_order) VALUES (?, ?, ?, ?, ?)', [sugarGroupId, name, price, isDef, disp]);
  }

  // Milk Group
  const milkGroupRes = run(`
    INSERT INTO modifier_groups (name, description, selection_type, min_selections, max_selections, is_mandatory, display_order)
    VALUES ('Milk Preference', 'Select milk type', 'SINGLE', 1, 1, 1, 2)
  `);
  const milkGroupId = milkGroupRes.lastInsertRowid;
  const milkOptions = [
    ['Standard Dairy Milk', 0, 1, 0],
    ['Oat Milk', 30.0, 0, 1],
    ['Almond Milk', 40.0, 0, 2]
  ];
  for (const [name, price, isDef, disp] of milkOptions) {
    run('INSERT INTO modifiers (group_id, name, price, is_default, display_order) VALUES (?, ?, ?, ?, ?)', [milkGroupId, name, price, isDef, disp]);
  }

  // Ice Level Group
  const iceGroupRes = run(`
    INSERT INTO modifier_groups (name, description, selection_type, min_selections, max_selections, is_mandatory, display_order)
    VALUES ('Ice Level', 'Select chilling preference', 'SINGLE', 1, 1, 1, 3)
  `);
  const iceGroupId = iceGroupRes.lastInsertRowid;
  const iceOptions = [
    ['No Ice', 0, 0, 0],
    ['Less Ice', 0, 0, 1],
    ['Normal Ice', 0, 1, 2], // default
    ['Extra Ice', 0, 0, 3]
  ];
  for (const [name, price, isDef, disp] of iceOptions) {
    run('INSERT INTO modifiers (group_id, name, price, is_default, display_order) VALUES (?, ?, ?, ?, ?)', [iceGroupId, name, price, isDef, disp]);
  }

  // Beverage Extras (Multiple)
  const extrasGroupRes = run(`
    INSERT INTO modifier_groups (name, description, selection_type, min_selections, max_selections, is_mandatory, display_order)
    VALUES ('Beverage Extras', 'Add delicious extra shots or syrups', 'MULTIPLE', 0, 3, 0, 4)
  `);
  const extrasGroupId = extrasGroupRes.lastInsertRowid;
  const extraOptions = [
    ['Extra Espresso Shot', 30.0, 0, 1],
    ['Whipped Cream Swirl', 20.0, 0, 2],
    ['Vanilla Scoop', 40.0, 0, 3],
    ['Belgian Chocolate Drizzle', 20.0, 0, 4]
  ];
  for (const [name, price, isDef, disp] of extraOptions) {
    run('INSERT INTO modifiers (group_id, name, price, is_default, display_order) VALUES (?, ?, ?, ?, ?)', [extrasGroupId, name, price, isDef, disp]);
  }

  // Fries Dips
  const dipGroupRes = run(`
    INSERT INTO modifier_groups (name, description, selection_type, min_selections, max_selections, is_mandatory, display_order)
    VALUES ('Gourmet Dips', 'Choose complimentary dips', 'MULTIPLE', 0, 3, 0, 5)
  `);
  const dipGroupId = dipGroupRes.lastInsertRowid;
  const dipOptions = [
    ['Garlic Aioli Mayo', 20.0, 0, 1],
    ['Warm Melted Cheese Dip', 30.0, 0, 2],
    ['Spicy Peri Peri Mayo', 20.0, 0, 3]
  ];
  for (const [name, price, isDef, disp] of dipOptions) {
    run('INSERT INTO modifiers (group_id, name, price, is_default, display_order) VALUES (?, ?, ?, ?, ?)', [dipGroupId, name, price, isDef, disp]);
  }

  // 11. Cafe Products (as requested in requirement #71)
  const cafeProducts = [
    {
      cat: 'Hot Beverages',
      name: 'Freshly Brewed Coffee',
      sku: 'CF-HOT-01',
      price: 60.0,
      cost_price: 18.0,
      kitchen: 'BAR',
      stock: 100,
      groups: [sugarGroupId, milkGroupId, extrasGroupId]
    },
    {
      cat: 'Cold Brews & Shakes',
      name: 'Signature Cold Coffee',
      sku: 'CF-COLD-01',
      price: 80.0,
      cost_price: 25.0,
      kitchen: 'BAR',
      stock: 75,
      groups: [sugarGroupId, iceGroupId, extrasGroupId]
    },
    {
      cat: 'Artisan Fries',
      name: 'Classic Golden French Fries',
      sku: 'FS-CLASSIC-01',
      price: 99.0,
      cost_price: 30.0,
      kitchen: 'KITCHEN',
      stock: 50,
      groups: [dipGroupId]
    },
    {
      cat: 'Artisan Fries',
      name: 'Peri Peri Seasoned Fries',
      sku: 'FS-PERI-01',
      price: 120.0,
      cost_price: 36.0,
      kitchen: 'KITCHEN',
      stock: 45,
      groups: [dipGroupId]
    },
    {
      cat: 'Artisan Fries',
      name: 'Cheesy Jalapeño Fries',
      sku: 'FS-CHEESE-01',
      price: 140.0,
      cost_price: 45.0,
      kitchen: 'KITCHEN',
      stock: 35,
      groups: [dipGroupId]
    },
    {
      cat: 'Artisan Fries',
      name: 'Loaded Supreme Fries',
      sku: 'FS-LOADED-01',
      price: 199.0,
      cost_price: 65.0,
      kitchen: 'KITCHEN',
      stock: 30,
      groups: [dipGroupId]
    },
    {
      cat: 'Sandwiches & Bites',
      name: 'Gourmet Grilled Cheese Sandwich',
      sku: 'SW-CHEESE-01',
      price: 99.0,
      cost_price: 32.0,
      kitchen: 'KITCHEN',
      stock: 25,
      groups: []
    },
    {
      cat: 'Chilled Drinks',
      name: 'Chilled Soft Drinks (Can 330ml)',
      sku: 'DK-SODA-01',
      price: 60.0,
      cost_price: 32.0,
      kitchen: 'BAR',
      stock: 120,
      groups: [iceGroupId]
    }
  ];

  for (const p of cafeProducts) {
    const pRes = run(`
      INSERT INTO products (
        category_id, name, sku, price, cost_price, tax_rate, gst_rate,
        hsn_sac, kitchen_station, track_inventory, is_available
      ) VALUES (?, ?, ?, ?, ?, 5.0, 5.0, '996331', ?, 1, 1)
    `, [catMap[p.cat], p.name, p.sku, p.price, p.cost_price, p.kitchen]);

    const prodId = pRes.lastInsertRowid;

    // Link modifier groups
    for (const gid of p.groups) {
      run('INSERT INTO product_modifier_groups (product_id, modifier_group_id) VALUES (?, ?)', [prodId, gid]);
    }

    // Initialize inventory
    run(`
      INSERT INTO inventory (product_id, current_stock, opening_stock, low_stock_threshold, ideal_stock, unit)
      VALUES (?, ?, ?, 10, 50, 'portion')
    `, [prodId, p.stock, p.stock]);
  }

  // 12. Membership Plans
  const privRes = run(`
    INSERT INTO memberships (
      name, code, description, price, duration_days, discount_percentage,
      cafe_discount_percentage, loyalty_multiplier, bonus_points, is_active
    ) VALUES (
      'Vinewood Privilege',
      'VW-PRIVILEGE',
      'Preferred gamer membership with 10% discount on entertainment and 5% off cafe items',
      999.0,
      90,
      10.0,
      5.0,
      1.5,
      100,
      1
    )
  `);
  const privId = privRes.lastInsertRowid;

  const sigRes = run(`
    INSERT INTO memberships (
      name, code, description, price, duration_days, discount_percentage,
      cafe_discount_percentage, loyalty_multiplier, bonus_points, is_active
    ) VALUES (
      'Vinewood Signature VIP',
      'VW-SIGNATURE',
      'VIP Tier with 2 free hours of PS5 & Pool, 15% entertainment discount, and 10% cafe discount',
      2499.0,
      180,
      15.0,
      10.0,
      2.0,
      300,
      1
    )
  `);
  const sigId = sigRes.lastInsertRowid;

  // Add free hours to Signature VIP plan (PS5 and Pool)
  const ps5Service = all("SELECT id FROM services WHERE short_name = 'PS5 Gaming'")[0].id;
  const poolService = all("SELECT id FROM services WHERE short_name = 'Billiards'")[0].id;

  run('INSERT INTO membership_service_benefits (membership_id, service_id, free_hours, free_sessions) VALUES (?, ?, 2.0, 2)', [sigId, ps5Service]);
  run('INSERT INTO membership_service_benefits (membership_id, service_id, free_hours, free_sessions) VALUES (?, ?, 2.0, 2)', [sigId, poolService]);

  // 13. Customers
  const cust1Res = run(`
    INSERT INTO customers (name, phone, email, notes, total_visits, lifetime_spend)
    VALUES ('Rahul Sharma', '+919876543210', 'rahul@example.com', 'Regular PS5 enthusiast; prefers Less Sugar coffee', 12, 4850.0)
  `);
  const cust1Id = cust1Res.lastInsertRowid;

  const cust2Res = run(`
    INSERT INTO customers (name, phone, email, notes, total_visits, lifetime_spend)
    VALUES ('Arjun Mehta', '+919812345678', 'arjun@example.com', 'Competitive billiards player', 6, 2100.0)
  `);
  const cust2Id = cust2Res.lastInsertRowid;

  const cust3Res = run(`
    INSERT INTO customers (name, phone, email, notes, total_visits, lifetime_spend)
    VALUES ('Priya Verma', '+919899887766', 'priya@example.com', 'Weekend simulator driver', 3, 950.0)
  `);
  const cust3Id = cust3Res.lastInsertRowid;

  // Assign Signature VIP to Rahul
  const custMemRes = run(`
    INSERT INTO customer_memberships (customer_id, membership_id, start_date, expiry_date, status, price_paid, notes)
    VALUES (?, ?, date('now'), date('now', '+180 days'), 'ACTIVE', 2499.0, 'Annual renewal promo')
  `, [cust1Id, sigId]);
  const custMemId = custMemRes.lastInsertRowid;

  // Ledger for Rahul's complimentary hours
  run(`
    INSERT INTO membership_benefit_ledger (customer_membership_id, service_id, action, hours_delta, hours_remaining, notes)
    VALUES (?, ?, 'GRANTED', 2.0, 2.0, 'Signature VIP benefit initialized')
  `, [custMemId, ps5Service]);

  run(`
    INSERT INTO membership_benefit_ledger (customer_membership_id, service_id, action, hours_delta, hours_remaining, notes)
    VALUES (?, ?, 'GRANTED', 2.0, 2.0, 'Signature VIP benefit initialized')
  `, [custMemId, poolService]);

  // Assign Privilege to Arjun
  run(`
    INSERT INTO customer_memberships (customer_id, membership_id, start_date, expiry_date, status, price_paid, notes)
    VALUES (?, ?, date('now'), date('now', '+90 days'), 'ACTIVE', 999.0, 'Standard registration')
  `, [cust2Id, privId]);

  // Loyalty accounts
  run('INSERT INTO loyalty_accounts (customer_id, points_balance, lifetime_points_earned, lifetime_points_redeemed) VALUES (?, 350, 400, 50)', [cust1Id]);
  run('INSERT INTO loyalty_accounts (customer_id, points_balance, lifetime_points_earned, lifetime_points_redeemed) VALUES (?, 120, 120, 0)', [cust2Id]);
  run('INSERT INTO loyalty_accounts (customer_id, points_balance, lifetime_points_earned, lifetime_points_redeemed) VALUES (?, 45, 45, 0)', [cust3Id]);

  // Loyalty Rules
  run(`
    INSERT INTO loyalty_rules (name, rule_type, spend_amount, points_awarded, redeem_points_unit, redeem_value)
    VALUES
      ('Cafe Purchase Loyalty', 'EARN_CAFE', 100.0, 1, 100, 50.0),
      ('Gaming Purchase Loyalty', 'EARN_ENTERTAINMENT', 100.0, 1, 100, 50.0),
      ('Points to Cash Discount', 'REDEEM_DISCOUNT', 100.0, 1, 100, 50.0)
  `);

  // 14. Coupons
  run(`
    INSERT INTO coupons (code, name, discount_type, discount_value, min_purchase, max_discount, is_active)
    VALUES
      ('VINEWOOD10', '10% Welcome Discount', 'PERCENTAGE', 10.0, 300.0, 150.0, 1),
      ('FLAT50', '₹50 Flat Gamer Off', 'FIXED', 50.0, 250.0, 50.0, 1)
  `);

  // 15. Cafe Dine-in Tables
  const tables = [
    ['T1', 'Table 1 (Window)', 4],
    ['T2', 'Table 2 (Lounge)', 4],
    ['T3', 'Table 3 (Gaming Area)', 6],
    ['T4', 'Table 4 (Bar Side)', 2],
    ['L1', 'VIP Lounge Booth 1', 8]
  ];
  for (const [num, name, cap] of tables) {
    run('INSERT INTO cafe_tables (table_number, name, capacity, status) VALUES (?, ?, ?, "AVAILABLE")', [num, name, cap]);
  }

  // 16. Tournaments and Esports Competitions
  try {
    const t1 = run(`
      INSERT INTO tournaments (
        name, game, tournament_date, start_time, entry_fee, prize_pool,
        max_players, team_size_type, status, notes
      ) VALUES (
        'Vinewood F1 RC Grand Prix', 'F1 RC Racing', date('now', '+5 days'), '16:00',
        500.0, 15000.0, 32, 'SOLO', 'REGISTRATION_OPEN', 'Official 1/10 scale Formula RC track championship with podium trophies.'
      )
    `);
    const t1Id = t1.lastInsertRowid;

    // T1 Prizes (1st, 2nd, 3rd)
    run('INSERT INTO tournament_prizes (tournament_id, position, prize_amount, prize_description, is_cash, custom_note) VALUES (?, 1, 8000.0, "1st Place Winner Trophy + Cash", 1, "Gold Cup")', [t1Id]);
    run('INSERT INTO tournament_prizes (tournament_id, position, prize_amount, prize_description, is_cash, custom_note) VALUES (?, 2, 4500.0, "2nd Place Silver Trophy + Cash", 1, "Silver Plaque")', [t1Id]);
    run('INSERT INTO tournament_prizes (tournament_id, position, prize_amount, prize_description, is_cash, custom_note) VALUES (?, 3, 2500.0, "3rd Place Bronze Plaque + Cash", 1, "Bronze Plaque")', [t1Id]);

    // T1 Participants
    run('INSERT INTO tournament_participants (tournament_id, team_name, customer_name, phone, player_count, entry_fee_paid, payment_status) VALUES (?, "Speedster 1", "Arjun Mehta", "+91 98765 00001", 1, 500.0, "PAID")', [t1Id]);
    run('INSERT INTO tournament_participants (tournament_id, team_name, customer_name, phone, player_count, entry_fee_paid, payment_status) VALUES (?, "Apex Predator", "Karan Sharma", "+91 98765 00002", 1, 500.0, "PAID")', [t1Id]);
    run('INSERT INTO tournament_participants (tournament_id, team_name, customer_name, phone, player_count, entry_fee_paid, payment_status) VALUES (?, "Redline Drift", "Rohit Verma", "+91 98765 00003", 1, 500.0, "PAID")', [t1Id]);

    const t2 = run(`
      INSERT INTO tournaments (
        name, game, tournament_date, start_time, entry_fee, prize_pool,
        max_players, team_size_type, status, notes
      ) VALUES (
        'FC 24 Weekend Showdown', 'PS5 FC 24', date('now', '+12 days'), '18:00',
        300.0, 7500.0, 16, 'SOLO', 'UPCOMING', '1v1 UEFA Champions League rules.'
      )
    `);
    const t2Id = t2.lastInsertRowid;
    run('INSERT INTO tournament_prizes (tournament_id, position, prize_amount, prize_description, is_cash) VALUES (?, 1, 4500.0, "Champion Trophy + Cash", 1)', [t2Id]);
    run('INSERT INTO tournament_prizes (tournament_id, position, prize_amount, prize_description, is_cash) VALUES (?, 2, 2000.0, "Runner-up Cash", 1)', [t2Id]);
    run('INSERT INTO tournament_prizes (tournament_id, position, prize_amount, prize_description, is_cash) VALUES (?, 3, 1000.0, "Third Place Cash", 1)', [t2Id]);
  } catch (e) {
    console.warn('[SEED] Tournament seed note:', e.message);
  }

  // 17. Club Expenses
  try {
    const todayStr = new Date().toISOString().split('T')[0];
    const expData = [
      ['RENT', 'Commercial Venue Monthly Lease', 65000.0, todayStr, 'BANK_TRANSFER', 'Primary arena premises rent', 1],
      ['UTILITIES', 'Electricity & High-Capacity Chillers', 14500.0, todayStr, 'UPI', 'Monthly BESCOM commercial bill', 1],
      ['MAINTENANCE', 'Sim Rig Thrustmaster Wheel Servicing', 4200.0, todayStr, 'CASH', 'Replaced dual force-feedback belt', 0],
      ['INVENTORY', 'Specialty Coffee Beans & Syrups Supply', 5800.0, todayStr, 'UPI', '10kg Blue Tokai Espresso Roast + Monin Syrups', 0],
      ['SALARIES', 'Floor Staff & Marshal Stipends', 28000.0, todayStr, 'BANK_TRANSFER', 'Part-time arena marshals & baristas', 1]
    ];
    for (const [cat, title, amt, dt, pm, desc, rec] of expData) {
      run(`
        INSERT INTO expenses (category, title, amount, expense_date, payment_method, description, is_recurring)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `, [cat, title, amt, dt, pm, desc, rec]);
    }
  } catch (e) {
    console.warn('[SEED] Expense seed note:', e.message);
  }

  // Save changes to disk
  forceSave();
  console.log('[SEED] Demo data seeded successfully with full relationships!');
}

if (require.main === module) {
  const isReset = process.argv.includes('--reset');
  seedDatabase(isReset)
    .then(() => {
      console.log('[SEED] Completed successfully.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('[SEED] Error during seeding:', err);
      process.exit(1);
    });
}

module.exports = { seedDatabase };
