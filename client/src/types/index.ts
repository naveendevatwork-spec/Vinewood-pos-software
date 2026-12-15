export interface User {
  id: number;
  name: string;
  username: string;
  email?: string;
  phone?: string;
  role_id: number;
  role_name: string;
  role_display: string;
  status: string;
}

export interface Service {
  id: number;
  name: string;
  short_name: string;
  category: string;
  description: string;
  icon: string;
  color: string;
  billing_model: string;
  base_price: number;
  base_duration_mins: number;
  billing_increment_mins: number;
  min_charge: number;
  min_charge_enabled?: number | boolean;
  min_duration_mins: number;
  max_duration_mins: number;
  grace_period_mins: number;
  rounding_method: string;
  pause_allowed: number;
  max_pause_mins: number;
  pause_is_free: number;
  pause_excluded_from_billing: number;
  overtime_rate?: number;
  gst_rate: number;
  display_order: number;
  membership_discount_eligible?: number;
  membership_freetime_eligible?: number;
  loyalty_points_eligible?: number;
  happy_hour_eligible?: number;
  special_pricing_eligible?: number;
  is_active: number;
  is_archived: number;
  pricing_mode?: 'PROPORTIONAL' | 'FIXED_BLOCK';
  additional_block_duration_mins?: number | null;
  additional_block_price?: number | null;
  stations?: Station[];
  addons?: ServiceAddon[];
  pricingRules?: ServicePricingRule[];
}

export interface Station {
  id: number;
  service_id: number;
  service_name?: string;
  service_full_name?: string;
  service_color?: string;
  name: string;
  code: string;
  location_area?: string;
  status: 'AVAILABLE' | 'RUNNING' | 'PAUSED' | 'RESERVED' | 'MAINTENANCE' | 'OUT_OF_SERVICE' | 'DISABLED';
  maintenance_status?: string;
  maintenance_notes?: string;
  display_order: number;
  is_active?: number;
  accessories_enabled?: number | boolean;
  is_archived: number;
}

export interface ServiceAddon {
  id: number;
  service_id?: number;
  name: string;
  description?: string;
  price: number;
  tax_rate: number;
  pricing_type: 'ONE_TIME' | 'PER_SESSION' | 'PER_HOUR' | 'PER_30_MIN' | 'PER_QTY';
  default_qty: number;
  max_qty: number;
  is_active: number;
  is_archived: number;
}

export interface ServicePricingRule {
  id: number;
  service_id: number;
  rule_name: string;
  rule_type: string;
  rate: number;
  billing_unit_mins: number;
  priority: number;
}

export interface LiveSession {
  id: number;
  station_id: number;
  station_name: string;
  station_code: string;
  service_id: number;
  service_name: string;
  service_short_name: string;
  service_icon: string;
  service_color: string;
  bill_id?: number;
  customer_id?: number;
  customer_name?: string;
  customer_phone?: string;
  membership_name?: string;
  start_time: string;
  end_time?: string;
  status: 'RUNNING' | 'PAUSED' | 'COMPLETED' | 'CANCELLED';
  liveElapsedSeconds: number;
  liveDurationMins: number;
  liveBillableMins: number;
  livePausedMins: number;
  currentBaseCharge: number;
  rawBaseCharge?: number;
  minChargeAmount?: number;
  minChargeEnabled?: boolean | number;
  minChargeApplied?: boolean | number;
  currentAddonsCharge: number;
  currentDiscountAmount: number;
  currentTaxableAmount: number;
  currentGstAmount: number;
  currentRunningAmount: number;
  appliedRules?: string[];
  pause_logs_json?: string;
  attachedAddons?: Array<{ id: number; name: string; quantity: number; unit_price: number; total_amount: number }>;
  isOrphaned?: boolean;
  orphanReason?: string;
  ageHours?: number;
}

export interface CafeCategory {
  id: number;
  name: string;
  description?: string;
  icon?: string;
  display_order: number;
  kitchen_station: 'BAR' | 'KITCHEN' | 'SNACK_BAR' | 'BOTH';
}

export interface ModifierOption {
  id: number;
  group_id: number;
  name: string;
  price: number;
  cost_price: number;
  is_default: number;
  display_order: number;
}

export interface ModifierGroup {
  id: number;
  name: string;
  description?: string;
  selection_type: 'SINGLE' | 'MULTIPLE';
  min_selections: number;
  max_selections: number;
  is_mandatory: number;
  options: ModifierOption[];
}

export interface CafeProduct {
  id: number;
  category_id: number;
  category_name?: string;
  name: string;
  sku?: string;
  description?: string;
  image?: string;
  price: number;
  base_price?: number;
  cost_price: number;
  tax_rate: number;
  gst_rate: number;
  kitchen_station: 'BAR' | 'KITCHEN';
  track_inventory: number;
  current_stock?: number;
  low_stock_threshold?: number;
  is_available: number;
  modifierGroups?: ModifierGroup[];
  variants?: any[];
}

export type Product = CafeProduct;

export interface BillItem {
  id?: number;
  bill_id?: number;
  item_type: 'ENTERTAINMENT' | 'CAFE' | 'ADDON' | 'MEMBERSHIP' | 'DISCOUNT';
  reference_id?: number;
  name: string;
  variant_name?: string;
  quantity: number;
  unit_price: number;
  discount_amount?: number;
  taxable_amount: number;
  tax_rate: number;
  cgst_amount: number;
  sgst_amount: number;
  total_amount: number;
  raw_charge?: number;
  min_charge?: number;
  min_charge_applied?: boolean | number;
  is_additional_charge?: boolean | number;
  additional_charge_reason?: string;
  modifiers?: Array<{ name: string; price: number }>;
  addons?: any[];
  session_duration_mins?: number;
  kitchen_status?: 'NEW' | 'PREPARING' | 'READY' | 'SERVED' | 'CANCELLED';
}

export interface Bill {
  id: number;
  invoice_number: string;
  order_number?: string;
  customer_id?: number;
  customer_name?: string;
  customer_phone?: string;
  table_id?: number;
  table_number?: string;
  bill_type: string;
  status: 'UNPAID' | 'PARTIALLY_PAID' | 'PAID' | 'REFUNDED' | 'PARTIALLY_REFUNDED' | 'VOID';
  gst_enabled?: number | boolean;
  subtotal: number;
  additional_charges_total?: number;
  discount_total: number;
  taxable_amount: number;
  cgst_amount: number;
  sgst_amount: number;
  round_off: number;
  grand_total: number;
  paid_amount: number;
  cashier_name?: string;
  created_at: string;
  items: BillItem[];
  payments: Array<{
    id: number;
    payment_method: string;
    amount: number;
    received_amount?: number;
    change_amount?: number;
    transaction_reference?: string;
    created_at: string;
  }>;
  refunds?: any[];
  spendingBreakdown?: any;
}

export interface BillingSettings {
  startingSeries: string;
  autoEnabled: boolean;
  customAllowed: boolean;
  nextOrderNumber: string;
  prefix?: string;
  digits?: number;
}

export interface Customer {
  id: number;
  name: string;
  phone?: string;
  email?: string;
  notes?: string;
  total_visits: number;
  lifetime_spend: number;
  points_balance?: number;
  membership_name?: string;
  member_discount?: number;
  free_hours_remaining?: number;
  membership_expiry?: string;
  active_membership_id?: number;
  recentBills?: Bill[];
  bills?: Bill[];
  spendingBreakdown?: any;
  complimentaryHours?: Array<{
    service_id: number;
    service_name: string;
    short_name: string;
    hours_remaining: number;
  }>;
}

export interface MembershipPlan {
  id: number;
  name: string;
  code: string;
  description: string;
  price: number;
  duration_days: number;
  discount_percentage: number;
  cafe_discount_percentage: number;
  loyalty_multiplier: number;
  bonus_points: number;
  is_active: number;
  benefits?: Array<{
    service_id: number;
    service_name: string;
    free_hours: number;
    free_sessions: number;
  }>;
}

export interface GSTSettings {
  id: number;
  legal_name: string;
  trade_name: string;
  gstin: string;
  phone: string;
  email: string;
  address_line1: string;
  address_line2?: string;
  city: string;
  state: string;
  state_code: string;
  invoice_prefix: string;
  default_entertainment_gst_rate: number;
  default_cafe_gst_rate: number;
  tax_inclusive: number;
  receipt_header_msg: string;
  receipt_footer_msg: string;
  receipt_terms: string;
  upi_id: string;
  upi_payee_name?: string;
  upi_instructions?: string;
  upi_qr_enabled: number;
  show_upi_qr_on_receipt?: number;
  receipt_paper_size: string;
  // Stage 3 Additions
  gst_enabled?: number | boolean;
  tax_calculation_mode?: 'INCLUSIVE' | 'EXCLUSIVE';
  show_gstin_on_bill?: number | boolean;
  show_tax_breakdown_on_bill?: number | boolean;
  logo_url?: string | null;
  show_logo_on_receipt?: number | boolean;
  date_time_format?: string;
  show_order_number_on_receipt?: number | boolean;
  show_payment_status_on_receipt?: number | boolean;
  show_recorded_payments_on_receipt?: number | boolean;
  show_cashier_name_on_receipt?: number | boolean;
  show_customer_phone_on_receipt?: number | boolean;
  show_item_breakdown_notes?: number | boolean;
  receipt_font_size?: string;
  receipt_padding?: string;
}

export interface DashboardKPIs {
  todaySales: number;
  todayOrders: number;
  todayDiscounts: number;
  todayTax: number;
  cafeRevenue: number;
  entertainmentRevenue: number;
  activeSessions: number;
  totalStations: number;
  occupiedStations: number;
  availableStations: number;
  maintenanceStations: number;
  lowStockCount: number;
  customersToday: number;
  avgBill: number;
}

export interface LoyaltyReward {
  id: number;
  title: string;
  description?: string;
  points_required: number;
  reward_value: number;
  category_restriction: 'BOTH' | 'CAFE' | 'ENTERTAINMENT' | 'MEMBERSHIP';
  expiry_days?: number;
  display_order: number;
  is_active: number;
  is_archived: number;
}

export interface LoyaltyConfigData {
  earn_entertainment: number;
  earn_cafe: number;
  earn_membership: number;
  earn_default: number;
  spend_per_point_unit: number;
  redeem_ratio: number;
  min_points_redeem: number;
  max_points_bill: number;
  redemption_category: string;
  bonus_first_visit: number;
  bonus_birthday: number;
  bonus_membership: number;
}

export interface LoyaltyLedgerItem {
  id: number;
  date: string;
  description: string;
  type: string;
  points_earned: number;
  points_redeemed: number;
  balance: number;
  created_by_name: string;
}

