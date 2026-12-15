/**
 * VINEWOOD POS – Built-in Default Catalogue
 * 
 * Version-controlled, independent seed dataset for the venue.
 * Guaranteed to be present on fresh installations, cloud resets, or project switches.
 * 
 * CRITICAL RULES:
 * 1. Default records are independent of Firebase.
 * 2. Editable through the POS admin interface.
 * 3. Never overwritten by launch re-seeding.
 * 4. NEVER insert demo customers, sample bills, fake payments, or demo transactions!
 */

const bcrypt = require('bcryptjs');

const DEFAULT_CATALOG_VERSION = 1;

// 1. System Settings
const DEFAULT_SETTINGS = [
  ['app_name', 'VINEWOOD POS & Management System', 'SYSTEM', 'Venue application title'],
  ['currency_symbol', '₹', 'SYSTEM', 'Default currency symbol'],
  ['currency_code', 'INR', 'SYSTEM', 'Currency standard ISO code'],
  ['timezone', 'Asia/Kolkata', 'SYSTEM', 'Venue time zone'],
  ['setup_wizard_completed', '1', 'SYSTEM', 'Initial onboarding flag'],
  ['allow_guest_billing', '1', 'POS', 'Permit walk-in transactions without phone number'],
  ['enforce_day_closing', '1', 'POS', 'Prompt for day closing before starting next day'],
  ['default_catalog_version', String(DEFAULT_CATALOG_VERSION), 'SYSTEM', 'Installed default catalog version']
];

// 2. GST and Tax Settings
const DEFAULT_GST_SETTINGS = {
  legal_name: 'VINEWOOD ENTERTAINMENT LLP',
  trade_name: 'VINEWOOD Entertainment & Café',
  gstin: '29AAAAA0000A1Z5',
  phone: '+91 98765 43210',
  email: 'billing@vinewood.com',
  address_line1: '104 Brigade Road, Ashok Nagar',
  city: 'Bengaluru',
  state: 'Karnataka',
  state_code: '29',
  invoice_prefix: 'VW-2026-',
  next_invoice_seq: 1001,
  default_entertainment_gst_rate: 18.0,
  default_cafe_gst_rate: 5.0,
  tax_inclusive: 0,
  gst_enabled: 0,
  receipt_header_msg: 'Welcome to VINEWOOD — Gaming, Lounge & Café',
  receipt_footer_msg: 'Thank you for visiting! Tag us on Instagram @vinewood.arena',
  upi_id: 'vinewood@upi',
  upi_qr_enabled: 0,
  show_order_number_on_receipt: 1,
  show_payment_status_on_receipt: 0,
  show_recorded_payments_on_receipt: 0,
  receipt_paper_size: '80mm'
};

// 3. User Roles
const DEFAULT_ROLES = [
  [1, 'OWNER', 'Business Owner', 'Full system access and financial controls', 1],
  [2, 'MANAGER', 'Operations Manager', 'Full POS, pricing review, day closing and reports access', 1],
  [3, 'CASHIER', 'Cashier / Billing Staff', 'Front-desk POS, session management, bills and payments', 1],
  [4, 'STAFF', 'Floor Staff', 'Station status check and basic customer assistance', 1]
];

// 4. Permissions Matrix
const DEFAULT_PERMISSIONS = [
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

// 5. Entertainment Services & Station Templates
const DEFAULT_SERVICES = [
  {
    id: 7,
    name: 'PlayStation5',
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
    pricing_mode: 'HOURLY',
    display_order: 1,
    stations: [
      { id: 51, name: 'PS5 #1', code: 'PS5-01', location_area: 'Lounge Area A' },
      { id: 52, name: 'PS5 #2', code: 'PS5-02', location_area: 'Lounge Area A' }
    ]
  },
  {
    id: 8,
    name: 'BILLIARDS',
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
    pricing_mode: 'HOURLY',
    display_order: 2,
    stations: [
      { id: 53, name: 'BS #1', code: 'BS-01', location_area: 'Billiards Arena' },
      { id: 54, name: 'BS #2', code: 'BS-02', location_area: 'Billiards Arena' }
    ]
  },
  {
    id: 9,
    name: 'SIMRACING',
    short_name: 'Racing Sim',
    category: 'SIMULATOR',
    description: 'Direct-drive motion cockpit with triple monitors and Fanatec force-feedback wheel',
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
    pricing_mode: 'HOURLY',
    display_order: 3,
    stations: [
      { id: 55, name: 'SIM #1', code: 'SIM-01', location_area: 'Sim Pit' }
    ]
  },
  {
    id: 10,
    name: 'SOCCER TABLE',
    short_name: 'Foosball',
    category: 'GAMING',
    description: 'Tornado tournament 4-player foosball soccer table',
    icon: 'Activity',
    color: '#ec4899',
    billing_model: 'HOURLY',
    base_price: 200.0,
    base_duration_mins: 15,
    billing_increment_mins: 15,
    min_charge: 50.0,
    min_duration_mins: 15,
    max_duration_mins: 240,
    grace_period_mins: 2,
    rounding_method: 'EXACT',
    pricing_mode: 'PROPORTIONAL',
    display_order: 4,
    stations: [
      { id: 56, name: 'ST #1', code: 'ST-01', location_area: 'Party Zone' }
    ]
  },
  {
    id: 11,
    name: 'FORMULA1',
    short_name: 'F1 RC Track',
    category: 'RC',
    description: 'High-speed carpet and asphalt indoor RC track with transponder telemetry',
    icon: 'Zap',
    color: '#ef4444',
    billing_model: 'HOURLY',
    base_price: 200.0,
    base_duration_mins: 15,
    billing_increment_mins: 15,
    min_charge: 100.0,
    min_duration_mins: 15,
    max_duration_mins: 180,
    grace_period_mins: 2,
    rounding_method: 'EXACT',
    pricing_mode: 'PROPORTIONAL',
    display_order: 5,
    stations: [
      { id: 57, name: 'F1 #1', code: 'F1-01', location_area: 'RC Track Pit' },
      { id: 58, name: 'F1 #2', code: 'F1-02', location_area: 'RC Track Pit' },
      { id: 59, name: 'F1 #3', code: 'F1-03', location_area: 'RC Track Pit' },
      { id: 60, name: 'F1 #4', code: 'F1-04', location_area: 'RC Track Pit' },
      { id: 61, name: 'F1 #5', code: 'F1-05', location_area: 'RC Track Pit' }
    ]
  },
  {
    id: 12,
    name: 'OFFROAD CARS',
    short_name: 'Offroad RC',
    category: 'RC',
    description: 'Moguls, jumps and crawler course for high-clearance offroad RC trucks',
    icon: 'Truck',
    color: '#8b5cf6',
    billing_model: 'HOURLY',
    base_price: 150.0,
    base_duration_mins: 15,
    billing_increment_mins: 15,
    min_charge: 75.0,
    min_duration_mins: 15,
    max_duration_mins: 180,
    grace_period_mins: 2,
    rounding_method: 'EXACT',
    pricing_mode: 'PROPORTIONAL',
    display_order: 6,
    stations: [
      { id: 62, name: 'OFF #1', code: 'OFF-01', location_area: 'Crawler Zone' },
      { id: 63, name: 'OFF #2', code: 'OFF-02', location_area: 'Crawler Zone' },
      { id: 64, name: 'OFF #3', code: 'OFF-03', location_area: 'Crawler Zone' },
      { id: 65, name: 'OFF #4', code: 'OFF-04', location_area: 'Crawler Zone' }
    ]
  },
  {
    id: 13,
    name: 'CONSTRUCTION RC',
    short_name: 'Construction',
    category: 'RC',
    description: 'Scale hydraulic excavators, dump trucks, and realistic sand construction site',
    icon: 'HardHat',
    color: '#eab308',
    billing_model: 'HOURLY',
    base_price: 150.0,
    base_duration_mins: 15,
    billing_increment_mins: 15,
    min_charge: 75.0,
    min_duration_mins: 15,
    max_duration_mins: 180,
    grace_period_mins: 2,
    rounding_method: 'EXACT',
    pricing_mode: 'PROPORTIONAL',
    display_order: 7,
    stations: [
      { id: 66, name: 'CONS #1', code: 'CONS-01', location_area: 'Sand Pit' },
      { id: 67, name: 'CONS #2', code: 'CONS-02', location_area: 'Sand Pit' },
      { id: 68, name: 'CONS #3', code: 'CONS-03', location_area: 'Sand Pit' },
      { id: 69, name: 'CONS #4', code: 'CONS-04', location_area: 'Sand Pit' }
    ]
  },
  {
    id: 14,
    name: 'PLAYSTATION4',
    short_name: 'PS4 Gaming',
    category: 'GAMING',
    description: 'Classic PS4 Pro entertainment station for retro and co-op splitscreen',
    icon: 'Gamepad',
    color: '#06b6d4',
    billing_model: 'HOURLY',
    base_price: 100.0,
    base_duration_mins: 60,
    billing_increment_mins: 15,
    min_charge: 50.0,
    min_duration_mins: 15,
    max_duration_mins: 360,
    grace_period_mins: 3,
    rounding_method: 'ROUND_UP',
    pricing_mode: 'HOURLY',
    display_order: 8,
    stations: [
      { id: 70, name: 'PS4 #1', code: 'PS4-01', location_area: 'Lounge Area B' }
    ]
  }
];

// 6. Cafe Categories
const DEFAULT_CAFE_CATEGORIES = [
  { id: 1, name: 'Hot Beverages', description: 'Freshly roasted coffees, gourmet teas and warm drinks', icon: 'Coffee', display_order: 1, kitchen_station: 'BAR' },
  { id: 2, name: 'Cold Brews & Shakes', description: 'Signature chilled cold coffees, frappes and milkshakes', icon: 'CupSoda', display_order: 2, kitchen_station: 'BAR' },
  { id: 3, name: 'Artisan Fries', description: 'Hand-cut gourmet potato fries with artisan dusts and melted cheeses', icon: 'Utensils', display_order: 3, kitchen_station: 'KITCHEN' },
  { id: 4, name: 'Sandwiches & Bites', description: 'Freshly toasted panini sandwiches, wraps and finger foods', icon: 'Sandwich', display_order: 4, kitchen_station: 'KITCHEN' },
  { id: 5, name: 'Chilled Drinks', description: 'Soft beverages, energy drinks, mineral water and iced teas', icon: 'GlassWater', display_order: 5, kitchen_station: 'BAR' }
];

// 7. Cafe Products (Clean, unique SKUs)
const DEFAULT_CAFE_PRODUCTS = [
  { id: 101, category_id: 1, name: 'Freshly Brewed Coffee', sku: 'CF-HOT-01', price: 60.0, cost_price: 18.0, kitchen_station: 'BAR', unit: 'cup', prep_time_mins: 5, stock: 100 },
  { id: 102, category_id: 2, name: 'Signature Cold Coffee', sku: 'CF-COLD-01', price: 80.0, cost_price: 25.0, kitchen_station: 'BAR', unit: 'glass', prep_time_mins: 6, stock: 75 },
  { id: 103, category_id: 3, name: 'Classic Golden French Fries', sku: 'FS-CLASSIC-01', price: 99.0, cost_price: 30.0, kitchen_station: 'KITCHEN', unit: 'portion', prep_time_mins: 8, stock: 50 },
  { id: 104, category_id: 3, name: 'Peri Peri Seasoned Fries', sku: 'FS-PERI-01', price: 120.0, cost_price: 36.0, kitchen_station: 'KITCHEN', unit: 'portion', prep_time_mins: 8, stock: 45 },
  { id: 105, category_id: 3, name: 'Cheesy Jalapeño Fries', sku: 'FS-CHEESE-01', price: 140.0, cost_price: 45.0, kitchen_station: 'KITCHEN', unit: 'portion', prep_time_mins: 10, stock: 35 },
  { id: 106, category_id: 3, name: 'Loaded Supreme Fries', sku: 'FS-LOADED-01', price: 199.0, cost_price: 65.0, kitchen_station: 'KITCHEN', unit: 'portion', prep_time_mins: 12, stock: 30 },
  { id: 107, category_id: 4, name: 'Gourmet Grilled Cheese Sandwich', sku: 'SW-CHEESE-01', price: 99.0, cost_price: 32.0, kitchen_station: 'KITCHEN', unit: 'sandwich', prep_time_mins: 8, stock: 25 },
  { id: 108, category_id: 5, name: 'Chilled Soft Drinks (Can 330ml)', sku: 'DK-SODA-01', price: 60.0, cost_price: 32.0, kitchen_station: 'BAR', unit: 'can', prep_time_mins: 1, stock: 120 }
];

// 8. Memberships
const DEFAULT_MEMBERSHIPS = [
  {
    id: 1,
    name: 'Vinewood Privilege',
    code: 'VW-PRIVILEGE',
    description: 'Preferred gamer membership with 10% discount on entertainment and 5% off cafe items',
    price: 999.0,
    duration_days: 90,
    discount_percentage: 10.0,
    cafe_discount_percentage: 5.0,
    loyalty_multiplier: 1.5,
    bonus_points: 100
  },
  {
    id: 2,
    name: 'Vinewood Signature VIP',
    code: 'VW-SIGNATURE',
    description: 'VIP Tier with 2 free hours of gaming, 15% entertainment discount, and 10% cafe discount',
    price: 2499.0,
    duration_days: 180,
    discount_percentage: 15.0,
    cafe_discount_percentage: 10.0,
    loyalty_multiplier: 2.0,
    bonus_points: 300
  }
];

// 9. Cafe Tables (Dine-in)
const DEFAULT_CAFE_TABLES = [
  ['T1', 'Table 1 (Window)', 4],
  ['T2', 'Table 2 (Lounge)', 4],
  ['T3', 'Table 3 (Gaming Area)', 6],
  ['T4', 'Table 4 (Bar Side)', 2],
  ['L1', 'VIP Lounge Booth 1', 8]
];

/**
 * Initializes the clean built-in default catalogue into SQLite.
 * Idempotent, safe, and guarantees non-empty baseline catalogs.
 * 
 * @param {object} db - Database wrapper instance
 * @param {object} options - { force: boolean }
 */
function initializeDefaultCatalog(db, options = { force: false }) {
  console.log('[CATALOG] Checking built-in default catalogue...');

  // 1. Settings
  for (const [k, v, cat, desc] of DEFAULT_SETTINGS) {
    db.run(
      'INSERT OR IGNORE INTO settings (key, value, category, description) VALUES (?, ?, ?, ?)',
      [k, v, cat, desc]
    );
  }

  // 2. GST Settings
  const checkGst = db.get('SELECT count(*) as c FROM gst_settings');
  if (!checkGst || checkGst.c === 0 || options.force) {
    db.run(`
      INSERT OR REPLACE INTO gst_settings (
        id, legal_name, trade_name, gstin, phone, email, address_line1, city, state, state_code,
        invoice_prefix, next_invoice_seq, default_entertainment_gst_rate, default_cafe_gst_rate,
        tax_inclusive, gst_enabled, receipt_header_msg, receipt_footer_msg, upi_id, upi_qr_enabled,
        show_order_number_on_receipt, show_payment_status_on_receipt, show_recorded_payments_on_receipt,
        receipt_paper_size
      ) VALUES (
        1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
      )
    `, [
      DEFAULT_GST_SETTINGS.legal_name, DEFAULT_GST_SETTINGS.trade_name, DEFAULT_GST_SETTINGS.gstin,
      DEFAULT_GST_SETTINGS.phone, DEFAULT_GST_SETTINGS.email, DEFAULT_GST_SETTINGS.address_line1,
      DEFAULT_GST_SETTINGS.city, DEFAULT_GST_SETTINGS.state, DEFAULT_GST_SETTINGS.state_code,
      DEFAULT_GST_SETTINGS.invoice_prefix, DEFAULT_GST_SETTINGS.next_invoice_seq,
      DEFAULT_GST_SETTINGS.default_entertainment_gst_rate, DEFAULT_GST_SETTINGS.default_cafe_gst_rate,
      DEFAULT_GST_SETTINGS.tax_inclusive, DEFAULT_GST_SETTINGS.gst_enabled,
      DEFAULT_GST_SETTINGS.receipt_header_msg,
      DEFAULT_GST_SETTINGS.receipt_footer_msg, DEFAULT_GST_SETTINGS.upi_id,
      DEFAULT_GST_SETTINGS.upi_qr_enabled,
      DEFAULT_GST_SETTINGS.show_order_number_on_receipt,
      DEFAULT_GST_SETTINGS.show_payment_status_on_receipt,
      DEFAULT_GST_SETTINGS.show_recorded_payments_on_receipt,
      DEFAULT_GST_SETTINGS.receipt_paper_size
    ]);
  }

  // 3. Roles
  for (const [id, name, dname, desc, isSys] of DEFAULT_ROLES) {
    db.run('INSERT OR IGNORE INTO roles (id, name, display_name, description, is_system) VALUES (?, ?, ?, ?, ?)', [id, name, dname, desc, isSys]);
  }

  // 4. Permissions
  for (const [code, mod, name, desc] of DEFAULT_PERMISSIONS) {
    db.run('INSERT OR IGNORE INTO permissions (code, module, name, description) VALUES (?, ?, ?, ?)', [code, mod, name, desc]);
  }

  // Role permissions
  const allPerms = db.all('SELECT id, code FROM permissions');
  for (const p of allPerms) {
    db.run('INSERT OR IGNORE INTO role_permissions (role_id, permission_id) VALUES (1, ?)', [p.id]); // OWNER
    if (p.code !== 'users.manage' && p.code !== 'settings.manage') {
      db.run('INSERT OR IGNORE INTO role_permissions (role_id, permission_id) VALUES (2, ?)', [p.id]); // MANAGER
    }
    if (p.code.startsWith('pos.') || p.code.startsWith('timer.')) {
      db.run('INSERT OR IGNORE INTO role_permissions (role_id, permission_id) VALUES (3, ?)', [p.id]); // CASHIER
    }
    if (p.code === 'pos.view' || p.code === 'timer.start' || p.code === 'timer.pause') {
      db.run('INSERT OR IGNORE INTO role_permissions (role_id, permission_id) VALUES (4, ?)', [p.id]); // STAFF
    }
  }

  // 5. Default Users
  const userCheck = db.get('SELECT count(*) as c FROM users');
  if (!userCheck || userCheck.c === 0 || options.force) {
    const adminHash = bcrypt.hashSync('password123', 10);
    const cashierHash = bcrypt.hashSync('cashier123', 10);
    db.run(`
      INSERT OR IGNORE INTO users (id, name, username, email, phone, password_hash, role_id, status)
      VALUES
        (1, 'Super Administrator', 'admin', 'admin@vinewood.com', '+919900011111', ?, 1, 'ACTIVE'),
        (2, 'Frontdesk Cashier', 'cashier', 'cashier@vinewood.com', '+919900033333', ?, 3, 'ACTIVE')
    `, [adminHash, cashierHash]);
  }

  // 6. Services & Stations
  const svcCheck = db.get('SELECT count(*) as c FROM services WHERE is_archived = 0');
  if (!svcCheck || svcCheck.c === 0 || options.force) {
    for (const svc of DEFAULT_SERVICES) {
      db.run(`
        INSERT OR IGNORE INTO services (
          id, name, short_name, category, description, icon, color, billing_model,
          base_price, base_duration_mins, billing_increment_mins, min_charge, min_duration_mins,
          max_duration_mins, grace_period_mins, rounding_method, pricing_mode, display_order,
          is_active, is_archived
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0)
      `, [
        svc.id, svc.name, svc.short_name, svc.category, svc.description,
        svc.icon, svc.color, svc.billing_model, svc.base_price, svc.base_duration_mins,
        svc.billing_increment_mins, svc.min_charge, svc.min_duration_mins,
        svc.max_duration_mins, svc.grace_period_mins, svc.rounding_method,
        svc.pricing_mode, svc.display_order
      ]);

      if (Array.isArray(svc.stations)) {
        for (const st of svc.stations) {
          db.run(`
            INSERT OR IGNORE INTO stations (
              id, service_id, name, code, status, location_area, maintenance_status,
              display_order, is_active, is_archived
            ) VALUES (?, ?, ?, ?, 'AVAILABLE', ?, 'OPERATIONAL', 0, 1, 0)
          `, [st.id, svc.id, st.name, st.code, st.location_area || 'Main Floor']);
        }
      }
    }
  }

  // 7. Cafe Categories
  for (const cat of DEFAULT_CAFE_CATEGORIES) {
    db.run(`
      INSERT OR IGNORE INTO cafe_categories (
        id, name, description, icon, display_order, kitchen_station, is_active, is_archived
      ) VALUES (?, ?, ?, ?, ?, ?, 1, 0)
    `, [cat.id, cat.name, cat.description, cat.icon, cat.display_order, cat.kitchen_station]);
  }

  // 8. Cafe Products
  for (const p of DEFAULT_CAFE_PRODUCTS) {
    db.run(`
      INSERT OR IGNORE INTO products (
        id, category_id, name, sku, price, cost_price, tax_rate, gst_rate,
        hsn_sac, kitchen_station, unit, prep_time_mins, track_inventory, is_available, is_archived
      ) VALUES (?, ?, ?, ?, ?, ?, 5.0, 5.0, '996331', ?, ?, ?, 1, 1, 0)
    `, [p.id, p.category_id, p.name, p.sku, p.price, p.cost_price, p.kitchen_station, p.unit, p.prep_time_mins]);

    if (p.stock) {
      db.run(`
        INSERT OR IGNORE INTO inventory (product_id, current_stock, opening_stock, low_stock_threshold, ideal_stock, unit)
        VALUES (?, ?, ?, 10, 50, ?)
      `, [p.id, p.stock, p.stock, p.unit]);
    }
  }

  // 9. Memberships
  for (const m of DEFAULT_MEMBERSHIPS) {
    db.run(`
      INSERT OR IGNORE INTO memberships (
        id, name, code, description, price, duration_days, discount_percentage,
        cafe_discount_percentage, loyalty_multiplier, bonus_points, is_active, is_archived
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0)
    `, [m.id, m.name, m.code, m.description, m.price, m.duration_days, m.discount_percentage, m.cafe_discount_percentage, m.loyalty_multiplier, m.bonus_points]);
  }

  // 10. Cafe Tables
  for (const [num, name, cap] of DEFAULT_CAFE_TABLES) {
    db.run('INSERT OR IGNORE INTO cafe_tables (table_number, name, capacity, status) VALUES (?, ?, ?, "AVAILABLE")', [num, name, cap]);
  }

  console.log('[CATALOG] Built-in default catalogue verified successfully.');
}

module.exports = {
  DEFAULT_CATALOG_VERSION,
  DEFAULT_SETTINGS,
  DEFAULT_GST_SETTINGS,
  DEFAULT_ROLES,
  DEFAULT_PERMISSIONS,
  DEFAULT_SERVICES,
  DEFAULT_CAFE_CATEGORIES,
  DEFAULT_CAFE_PRODUCTS,
  DEFAULT_MEMBERSHIPS,
  initializeDefaultCatalog
};
