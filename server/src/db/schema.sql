-- VINEWOOD Complete Relational Database Schema
-- Supports SQLite & standard SQL engines with foreign keys, checks and indexes

PRAGMA foreign_keys = ON;

-- 1. System Settings & Configuration
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'SYSTEM',
  description TEXT,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 2. GST and Tax Configuration
CREATE TABLE IF NOT EXISTS gst_settings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  legal_name TEXT NOT NULL,
  trade_name TEXT NOT NULL,
  gstin TEXT NOT NULL,
  phone TEXT,
  email TEXT,
  address_line1 TEXT,
  address_line2 TEXT,
  city TEXT,
  state TEXT NOT NULL DEFAULT 'Karnataka',
  state_code TEXT NOT NULL DEFAULT '29',
  pincode TEXT,
  invoice_prefix TEXT NOT NULL DEFAULT 'VW',
  next_invoice_seq INTEGER NOT NULL DEFAULT 1001,
  default_entertainment_gst_rate REAL NOT NULL DEFAULT 18.0,
  default_cafe_gst_rate REAL NOT NULL DEFAULT 5.0,
  tax_inclusive BOOLEAN NOT NULL DEFAULT 0,
  gst_enabled BOOLEAN NOT NULL DEFAULT 0,
  receipt_header_msg TEXT DEFAULT 'Welcome to VINEWOOD',
  receipt_footer_msg TEXT DEFAULT 'Thank you for gaming with us! Visit again.',
  receipt_terms TEXT DEFAULT 'Goods & services once sold cannot be refunded without supervisor approval.',
  upi_id TEXT DEFAULT 'vinewood@upi',
  upi_qr_enabled BOOLEAN NOT NULL DEFAULT 0,
  show_order_number_on_receipt BOOLEAN NOT NULL DEFAULT 1,
  show_payment_status_on_receipt BOOLEAN NOT NULL DEFAULT 0,
  show_recorded_payments_on_receipt BOOLEAN NOT NULL DEFAULT 0,
  receipt_paper_size TEXT NOT NULL DEFAULT '80mm',
  is_active BOOLEAN NOT NULL DEFAULT 1,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 3. Roles and Permissions
CREATE TABLE IF NOT EXISTS roles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT UNIQUE NOT NULL,
  display_name TEXT NOT NULL,
  description TEXT,
  is_system BOOLEAN NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS permissions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT UNIQUE NOT NULL,
  module TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT
);

CREATE TABLE IF NOT EXISTS role_permissions (
  role_id INTEGER NOT NULL,
  permission_id INTEGER NOT NULL,
  PRIMARY KEY (role_id, permission_id),
  FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE,
  FOREIGN KEY (permission_id) REFERENCES permissions(id) ON DELETE CASCADE
);

-- 4. Users (Staff, Cashiers, Managers, Admins)
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  username TEXT UNIQUE NOT NULL,
  email TEXT,
  phone TEXT,
  password_hash TEXT NOT NULL,
  role_id INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK(status IN ('ACTIVE', 'INACTIVE', 'SUSPENDED')),
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (role_id) REFERENCES roles(id)
);

-- 5. Entertainment Services
CREATE TABLE IF NOT EXISTS services (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  short_name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'GAMING',
  description TEXT,
  icon TEXT DEFAULT 'Gamepad2',
  color TEXT DEFAULT '#38bdf8',
  billing_model TEXT NOT NULL DEFAULT 'HOURLY' CHECK(billing_model IN ('HOURLY', 'PER_MINUTE', 'PER_15_MIN', 'PER_30_MIN', 'FIXED_SESSION', 'TIERED')),
  base_price REAL NOT NULL DEFAULT 150.0,
  base_duration_mins INTEGER NOT NULL DEFAULT 60,
  billing_increment_mins INTEGER NOT NULL DEFAULT 15,
  min_charge REAL NOT NULL DEFAULT 50.0,
  min_charge_enabled BOOLEAN NOT NULL DEFAULT 0,
  min_duration_mins INTEGER NOT NULL DEFAULT 15,
  max_duration_mins INTEGER NOT NULL DEFAULT 480,
  grace_period_mins INTEGER NOT NULL DEFAULT 3,
  rounding_method TEXT NOT NULL DEFAULT 'ROUND_UP' CHECK(rounding_method IN ('ROUND_UP', 'ROUND_DOWN', 'ROUND_NEAREST')),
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
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 6. Stations (Resources e.g. PS5 #1, Table #1, F1-01)
CREATE TABLE IF NOT EXISTS stations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  service_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  code TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'AVAILABLE' CHECK(status IN ('AVAILABLE', 'RUNNING', 'PAUSED', 'RESERVED', 'MAINTENANCE', 'OUT_OF_SERVICE')),
  maintenance_status TEXT,
  maintenance_notes TEXT,
  pricing_override_json TEXT,
  display_order INTEGER NOT NULL DEFAULT 0,
  is_archived BOOLEAN NOT NULL DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (service_id) REFERENCES services(id)
);

-- 7. Entertainment Add-ons (Extra Controller, Headset, Premium Wheel)
CREATE TABLE IF NOT EXISTS service_addons (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  service_id INTEGER,
  name TEXT NOT NULL,
  description TEXT,
  price REAL NOT NULL DEFAULT 0.0,
  tax_rate REAL NOT NULL DEFAULT 18.0,
  pricing_type TEXT NOT NULL DEFAULT 'PER_SESSION' CHECK(pricing_type IN ('ONE_TIME', 'PER_SESSION', 'PER_HOUR', 'PER_30_MIN', 'PER_QTY')),
  default_qty INTEGER NOT NULL DEFAULT 1,
  max_qty INTEGER NOT NULL DEFAULT 10,
  is_active BOOLEAN NOT NULL DEFAULT 1,
  is_archived BOOLEAN NOT NULL DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (service_id) REFERENCES services(id) ON DELETE SET NULL
);

-- 8. Advanced Service Pricing Rules (Tiered, Weekend, Peak/Off-peak)
CREATE TABLE IF NOT EXISTS service_pricing_rules (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  service_id INTEGER NOT NULL,
  rule_name TEXT NOT NULL,
  rule_type TEXT NOT NULL CHECK(rule_type IN ('WEEKEND', 'PEAK', 'OFF_PEAK', 'TIERED', 'CUSTOM')),
  day_of_week TEXT, -- Comma-separated: Mon,Tue,Wed,Thu,Fri,Sat,Sun
  start_time TEXT, -- HH:MM
  end_time TEXT,   -- HH:MM
  min_duration_mins INTEGER DEFAULT 0,
  max_duration_mins INTEGER DEFAULT 9999,
  rate REAL NOT NULL,
  billing_unit_mins INTEGER NOT NULL DEFAULT 60,
  priority INTEGER NOT NULL DEFAULT 10,
  is_active BOOLEAN NOT NULL DEFAULT 1,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (service_id) REFERENCES services(id) ON DELETE CASCADE
);

-- 9. Happy Hour Rules
CREATE TABLE IF NOT EXISTS happy_hours (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  description TEXT,
  days_of_week TEXT NOT NULL, -- e.g. "Mon,Tue,Wed,Thu,Fri"
  start_time TEXT NOT NULL,   -- "14:00"
  end_time TEXT NOT NULL,     -- "17:00"
  start_date DATE,
  end_date DATE,
  service_id INTEGER, -- NULL applies to all services
  discount_type TEXT NOT NULL CHECK(discount_type IN ('PERCENTAGE', 'FIXED_PRICE', 'FLAT_DISCOUNT')),
  discount_value REAL NOT NULL,
  priority INTEGER NOT NULL DEFAULT 5,
  is_active BOOLEAN NOT NULL DEFAULT 1,
  is_archived BOOLEAN NOT NULL DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (service_id) REFERENCES services(id) ON DELETE CASCADE
);

-- 10. Special Days / Holidays Calendar
CREATE TABLE IF NOT EXISTS holidays_calendar (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  event_date DATE NOT NULL UNIQUE,
  pricing_type TEXT NOT NULL DEFAULT 'WEEKEND' CHECK(pricing_type IN ('WEEKEND', 'SPECIAL_MULTIPLIER', 'SURCHARGE')),
  multiplier REAL NOT NULL DEFAULT 1.2,
  description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT 1,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 11. Cafe Categories
CREATE TABLE IF NOT EXISTS cafe_categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  description TEXT,
  icon TEXT DEFAULT 'Coffee',
  display_order INTEGER NOT NULL DEFAULT 0,
  kitchen_station TEXT NOT NULL DEFAULT 'BAR' CHECK(kitchen_station IN ('BAR', 'KITCHEN', 'SNACK_BAR', 'BOTH')),
  is_active BOOLEAN NOT NULL DEFAULT 1,
  is_archived BOOLEAN NOT NULL DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 12. Cafe Products
CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  category_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  sku TEXT UNIQUE,
  description TEXT,
  image TEXT,
  price REAL NOT NULL,
  cost_price REAL DEFAULT 0.0,
  tax_rate REAL NOT NULL DEFAULT 5.0,
  gst_rate REAL NOT NULL DEFAULT 5.0,
  hsn_sac TEXT DEFAULT '996331',
  unit TEXT NOT NULL DEFAULT 'item',
  prep_time_mins INTEGER DEFAULT 5,
  kitchen_station TEXT NOT NULL DEFAULT 'BAR' CHECK(kitchen_station IN ('BAR', 'KITCHEN', 'SNACK_BAR', 'BOTH')),
  track_inventory BOOLEAN NOT NULL DEFAULT 0,
  display_order INTEGER NOT NULL DEFAULT 0,
  is_available BOOLEAN NOT NULL DEFAULT 1,
  is_archived BOOLEAN NOT NULL DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (category_id) REFERENCES cafe_categories(id)
);

-- 13. Product Variants (Sizes, Styles)
CREATE TABLE IF NOT EXISTS product_variants (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  price REAL NOT NULL,
  cost_price REAL DEFAULT 0.0,
  is_default BOOLEAN NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT 1,
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
);

-- 14. Modifier Groups (Sugar, Milk, Ice, Extras)
CREATE TABLE IF NOT EXISTS modifier_groups (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  description TEXT,
  selection_type TEXT NOT NULL DEFAULT 'SINGLE' CHECK(selection_type IN ('SINGLE', 'MULTIPLE')),
  min_selections INTEGER NOT NULL DEFAULT 0,
  max_selections INTEGER NOT NULL DEFAULT 1,
  is_mandatory BOOLEAN NOT NULL DEFAULT 0,
  display_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT 1,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 15. Product Modifier Groups Link
CREATE TABLE IF NOT EXISTS product_modifier_groups (
  product_id INTEGER NOT NULL,
  modifier_group_id INTEGER NOT NULL,
  PRIMARY KEY (product_id, modifier_group_id),
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
  FOREIGN KEY (modifier_group_id) REFERENCES modifier_groups(id) ON DELETE CASCADE
);

-- 16. Modifiers
CREATE TABLE IF NOT EXISTS modifiers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  group_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  price REAL NOT NULL DEFAULT 0.0,
  cost_price REAL DEFAULT 0.0,
  is_default BOOLEAN NOT NULL DEFAULT 0,
  display_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT 1,
  FOREIGN KEY (group_id) REFERENCES modifier_groups(id) ON DELETE CASCADE
);

-- 17. Inventory & Stock Tracking
CREATE TABLE IF NOT EXISTS inventory (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL UNIQUE,
  current_stock REAL NOT NULL DEFAULT 0.0,
  opening_stock REAL NOT NULL DEFAULT 0.0,
  low_stock_threshold REAL NOT NULL DEFAULT 10.0,
  ideal_stock REAL DEFAULT 50.0,
  unit TEXT NOT NULL DEFAULT 'portion',
  last_restocked_at DATETIME,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS stock_transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL,
  transaction_type TEXT NOT NULL CHECK(transaction_type IN ('PURCHASE', 'SALE', 'WASTAGE', 'DAMAGED', 'ADJUSTMENT', 'TRANSFER')),
  quantity REAL NOT NULL,
  previous_stock REAL NOT NULL,
  new_stock REAL NOT NULL,
  unit_cost REAL DEFAULT 0.0,
  reason TEXT NOT NULL,
  authorized_by INTEGER,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (product_id) REFERENCES products(id),
  FOREIGN KEY (authorized_by) REFERENCES users(id)
);

-- 18. Customers
CREATE TABLE IF NOT EXISTS customers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  phone TEXT UNIQUE,
  email TEXT,
  address TEXT,
  date_of_birth DATE,
  notes TEXT,
  total_visits INTEGER NOT NULL DEFAULT 0,
  lifetime_spend REAL NOT NULL DEFAULT 0.0,
  is_archived BOOLEAN NOT NULL DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 19. Memberships & Plans
CREATE TABLE IF NOT EXISTS memberships (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  code TEXT NOT NULL UNIQUE,
  description TEXT,
  price REAL NOT NULL,
  duration_days INTEGER NOT NULL DEFAULT 30,
  discount_percentage REAL NOT NULL DEFAULT 10.0,
  cafe_discount_percentage REAL NOT NULL DEFAULT 5.0,
  loyalty_multiplier REAL NOT NULL DEFAULT 1.5,
  bonus_points INTEGER NOT NULL DEFAULT 100,
  is_active BOOLEAN NOT NULL DEFAULT 1,
  is_archived BOOLEAN NOT NULL DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 20. Membership Service Benefits (Free Hours / Sessions per Service)
CREATE TABLE IF NOT EXISTS membership_service_benefits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  membership_id INTEGER NOT NULL,
  service_id INTEGER NOT NULL,
  free_hours REAL NOT NULL DEFAULT 0.0,
  free_sessions INTEGER NOT NULL DEFAULT 0,
  FOREIGN KEY (membership_id) REFERENCES memberships(id) ON DELETE CASCADE,
  FOREIGN KEY (service_id) REFERENCES services(id) ON DELETE CASCADE
);

-- 21. Customer Subscribed Memberships
CREATE TABLE IF NOT EXISTS customer_memberships (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_id INTEGER NOT NULL,
  membership_id INTEGER NOT NULL,
  start_date DATE NOT NULL,
  expiry_date DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK(status IN ('ACTIVE', 'EXPIRED', 'CANCELLED', 'UPGRADED')),
  price_paid REAL NOT NULL,
  notes TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (customer_id) REFERENCES customers(id),
  FOREIGN KEY (membership_id) REFERENCES memberships(id)
);

-- 22. Membership Benefit Ledger (Complimentary Hours Audit Trail)
CREATE TABLE IF NOT EXISTS membership_benefit_ledger (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_membership_id INTEGER NOT NULL,
  service_id INTEGER NOT NULL,
  session_id INTEGER,
  action TEXT NOT NULL CHECK(action IN ('GRANTED', 'USED', 'EXPIRED', 'RESTORED', 'BONUS')),
  hours_delta REAL NOT NULL,
  hours_remaining REAL NOT NULL,
  notes TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (customer_membership_id) REFERENCES customer_memberships(id),
  FOREIGN KEY (service_id) REFERENCES services(id)
);

-- 23. Loyalty Points Accounts & Ledger
CREATE TABLE IF NOT EXISTS loyalty_accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_id INTEGER NOT NULL UNIQUE,
  points_balance INTEGER NOT NULL DEFAULT 0,
  lifetime_points_earned INTEGER NOT NULL DEFAULT 0,
  lifetime_points_redeemed INTEGER NOT NULL DEFAULT 0,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS loyalty_transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_id INTEGER NOT NULL,
  bill_id INTEGER,
  type TEXT NOT NULL CHECK(type IN ('EARNED', 'REDEEMED', 'EXPIRED', 'ADJUSTED', 'BONUS', 'CANCELLED')),
  points INTEGER NOT NULL,
  balance_after INTEGER NOT NULL,
  reason TEXT NOT NULL,
  created_by INTEGER,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (customer_id) REFERENCES customers(id),
  FOREIGN KEY (created_by) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS loyalty_rules (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  rule_type TEXT NOT NULL CHECK(rule_type IN ('EARN_CAFE', 'EARN_ENTERTAINMENT', 'EARN_MEMBERSHIP', 'REDEEM_DISCOUNT', 'REDEEM_TIME')),
  spend_amount REAL NOT NULL DEFAULT 100.0,
  points_awarded INTEGER NOT NULL DEFAULT 1,
  redeem_points_unit INTEGER NOT NULL DEFAULT 100,
  redeem_value REAL NOT NULL DEFAULT 50.0,
  service_id INTEGER,
  is_active BOOLEAN NOT NULL DEFAULT 1,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (service_id) REFERENCES services(id)
);

-- 24. Coupons & Universal Discounts
CREATE TABLE IF NOT EXISTS coupons (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  discount_type TEXT NOT NULL CHECK(discount_type IN ('PERCENTAGE', 'FIXED')),
  discount_value REAL NOT NULL,
  min_purchase REAL NOT NULL DEFAULT 0.0,
  max_discount REAL,
  start_date DATE,
  end_date DATE,
  usage_limit INTEGER,
  used_count INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT 1,
  is_archived BOOLEAN NOT NULL DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 25. Cafe Tables
CREATE TABLE IF NOT EXISTS cafe_tables (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  table_number TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  capacity INTEGER NOT NULL DEFAULT 4,
  status TEXT NOT NULL DEFAULT 'AVAILABLE' CHECK(status IN ('AVAILABLE', 'OCCUPIED', 'RESERVED', 'CLEANING')),
  current_bill_id INTEGER,
  is_active BOOLEAN NOT NULL DEFAULT 1,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 26. Bills / Invoices (Unified Master Invoice)
CREATE TABLE IF NOT EXISTS bills (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  invoice_number TEXT NOT NULL UNIQUE,
  order_number TEXT UNIQUE,
  customer_id INTEGER,
  table_id INTEGER,
  bill_type TEXT NOT NULL DEFAULT 'UNIFIED' CHECK(bill_type IN ('ENTERTAINMENT', 'CAFE', 'MEMBERSHIP', 'UNIFIED')),
  status TEXT NOT NULL DEFAULT 'UNPAID' CHECK(status IN ('UNPAID', 'PARTIALLY_PAID', 'PAID', 'REFUNDED', 'PARTIALLY_REFUNDED', 'VOID')),
  subtotal REAL NOT NULL DEFAULT 0.0,
  additional_charges_total REAL NOT NULL DEFAULT 0.0,
  discount_total REAL NOT NULL DEFAULT 0.0,
  discount_breakdown_json TEXT,
  taxable_amount REAL NOT NULL DEFAULT 0.0,
  cgst_amount REAL NOT NULL DEFAULT 0.0,
  sgst_amount REAL NOT NULL DEFAULT 0.0,
  igst_amount REAL NOT NULL DEFAULT 0.0,
  round_off REAL NOT NULL DEFAULT 0.0,
  grand_total REAL NOT NULL DEFAULT 0.0,
  paid_amount REAL NOT NULL DEFAULT 0.0,
  notes TEXT,
  gst_enabled BOOLEAN NOT NULL DEFAULT 0,
  cashier_id INTEGER,
  void_reason TEXT,
  voided_by INTEGER,
  voided_at DATETIME,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (customer_id) REFERENCES customers(id),
  FOREIGN KEY (table_id) REFERENCES cafe_tables(id),
  FOREIGN KEY (cashier_id) REFERENCES users(id),
  FOREIGN KEY (voided_by) REFERENCES users(id)
);

-- 27. Bill Items (Historical Snapshots of purchased items)
CREATE TABLE IF NOT EXISTS bill_items (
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
  FOREIGN KEY (bill_id) REFERENCES bills(id) ON DELETE CASCADE
);

-- 28. Active & Historical Entertainment Sessions
CREATE TABLE IF NOT EXISTS entertainment_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  station_id INTEGER NOT NULL,
  service_id INTEGER NOT NULL,
  bill_id INTEGER,
  customer_id INTEGER,
  customer_membership_id INTEGER,
  start_time DATETIME NOT NULL,
  end_time DATETIME,
  status TEXT NOT NULL DEFAULT 'RUNNING' CHECK(status IN ('RUNNING', 'PAUSED', 'COMPLETED', 'CANCELLED', 'TRANSFERRED')),
  pause_total_seconds INTEGER NOT NULL DEFAULT 0,
  last_pause_start DATETIME,
  is_pause_billed BOOLEAN NOT NULL DEFAULT 0,
  free_hours_used_mins INTEGER NOT NULL DEFAULT 0,
  raw_base_charge REAL DEFAULT 0.0,
  min_charge REAL DEFAULT 0.0,
  min_charge_applied BOOLEAN DEFAULT 0,
  base_charge REAL NOT NULL DEFAULT 0.0,
  addons_charge REAL NOT NULL DEFAULT 0.0,
  discount_amount REAL NOT NULL DEFAULT 0.0,
  final_amount REAL NOT NULL DEFAULT 0.0,
  pause_logs_json TEXT DEFAULT '[]',
  notes TEXT,
  created_by INTEGER,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (station_id) REFERENCES stations(id),
  FOREIGN KEY (service_id) REFERENCES services(id),
  FOREIGN KEY (bill_id) REFERENCES bills(id) ON DELETE SET NULL,
  FOREIGN KEY (customer_id) REFERENCES customers(id),
  FOREIGN KEY (created_by) REFERENCES users(id)
);

-- 29. Payments (Multi-payment & Split-payment support)
CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  bill_id INTEGER NOT NULL,
  payment_method TEXT NOT NULL CHECK(payment_method IN ('CASH', 'UPI', 'CARD', 'BANK_TRANSFER', 'LOYALTY_POINTS', 'OTHER')),
  amount REAL NOT NULL,
  received_amount REAL,
  change_amount REAL DEFAULT 0.0,
  transaction_reference TEXT,
  notes TEXT,
  gst_enabled BOOLEAN NOT NULL DEFAULT 0,
  cashier_id INTEGER,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (bill_id) REFERENCES bills(id) ON DELETE CASCADE,
  FOREIGN KEY (cashier_id) REFERENCES users(id)
);

-- 30. Refunds
CREATE TABLE IF NOT EXISTS refunds (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  bill_id INTEGER NOT NULL,
  refund_type TEXT NOT NULL CHECK(refund_type IN ('FULL', 'PARTIAL', 'ITEM')),
  amount REAL NOT NULL,
  reason TEXT NOT NULL,
  authorized_by INTEGER NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (bill_id) REFERENCES bills(id),
  FOREIGN KEY (authorized_by) REFERENCES users(id)
);

-- 31. Reservations & Waitlist
CREATE TABLE IF NOT EXISTS reservations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_id INTEGER,
  customer_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  service_id INTEGER NOT NULL,
  station_id INTEGER,
  reservation_date DATE NOT NULL,
  start_time TEXT NOT NULL,
  duration_mins INTEGER NOT NULL DEFAULT 60,
  guest_count INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'RESERVED' CHECK(status IN ('RESERVED', 'CONFIRMED', 'CHECKED_IN', 'COMPLETED', 'CANCELLED', 'NO_SHOW')),
  notes TEXT,
  created_by INTEGER,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (customer_id) REFERENCES customers(id),
  FOREIGN KEY (service_id) REFERENCES services(id),
  FOREIGN KEY (station_id) REFERENCES stations(id)
);

CREATE TABLE IF NOT EXISTS waitlist (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_name TEXT NOT NULL,
  phone TEXT,
  service_id INTEGER NOT NULL,
  party_size INTEGER NOT NULL DEFAULT 1,
  estimated_wait_mins INTEGER NOT NULL DEFAULT 15,
  status TEXT NOT NULL DEFAULT 'WAITING' CHECK(status IN ('WAITING', 'NOTIFIED', 'SEATED', 'CANCELLED')),
  notes TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (service_id) REFERENCES services(id)
);

-- 32. End-of-Day Register Closing (Z-Report)
CREATE TABLE IF NOT EXISTS day_closings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  closing_date DATE NOT NULL UNIQUE,
  closed_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  closed_by INTEGER NOT NULL,
  total_bills_count INTEGER NOT NULL DEFAULT 0,
  gross_sales REAL NOT NULL DEFAULT 0.0,
  net_sales REAL NOT NULL DEFAULT 0.0,
  total_discounts REAL NOT NULL DEFAULT 0.0,
  total_tax REAL NOT NULL DEFAULT 0.0,
  total_refunds REAL NOT NULL DEFAULT 0.0,
  total_cash_expected REAL NOT NULL DEFAULT 0.0,
  total_cash_actual REAL NOT NULL DEFAULT 0.0,
  cash_difference REAL NOT NULL DEFAULT 0.0,
  total_upi REAL NOT NULL DEFAULT 0.0,
  total_card REAL NOT NULL DEFAULT 0.0,
  total_other REAL NOT NULL DEFAULT 0.0,
  notes TEXT,
  is_locked BOOLEAN NOT NULL DEFAULT 1,
  FOREIGN KEY (closed_by) REFERENCES users(id)
);

-- 33. Universal Audit Trail
CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  user_name TEXT,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  old_values_json TEXT,
  new_values_json TEXT,
  reason TEXT,
  ip_address TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Performance Indexes
CREATE INDEX IF NOT EXISTS idx_stations_service ON stations(service_id);
CREATE INDEX IF NOT EXISTS idx_sessions_station ON entertainment_sessions(station_id);
CREATE INDEX IF NOT EXISTS idx_sessions_status ON entertainment_sessions(status);
CREATE INDEX IF NOT EXISTS idx_bills_status ON bills(status);
CREATE INDEX IF NOT EXISTS idx_bills_invoice ON bills(invoice_number);
CREATE INDEX IF NOT EXISTS idx_bills_created ON bills(created_at);
CREATE INDEX IF NOT EXISTS idx_bill_items_bill ON bill_items(bill_id);
CREATE INDEX IF NOT EXISTS idx_products_category ON products(category_id);
CREATE INDEX IF NOT EXISTS idx_customers_phone ON customers(phone);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at);
