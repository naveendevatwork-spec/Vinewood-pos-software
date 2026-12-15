export type KDSStatus = 'NOT_SENT' | 'WAITING' | 'PREPARING' | 'READY' | 'SERVED' | 'CANCELLED';

export interface KDSItem {
  id: string; // e.g. kds_12_34
  basketId: number;
  orderNumber: string;
  customerName: string;
  tableOrStation?: string;
  itemId: number;
  itemName: string;
  quantity: number;
  unitPrice?: number;
  modifiers?: Array<{ name: string; price?: number }>;
  notes?: string;
  status: KDSStatus;
  sentToKDSAt: number; // Unix ms
  preparingStartedAt?: number | null; // Unix ms
  readyAt?: number | null; // Unix ms
  prepDurationSeconds?: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface GroupedOrderTicket {
  orderKey: string; // basketId or orderNumber
  orderNumber: string;
  customerName: string;
  tableOrStation: string;
  sentToKDSAt: number;
  items: KDSItem[];
  allWaiting: boolean;
  allPreparing: boolean;
  allReady: boolean;
  hasWaiting: boolean;
  hasPreparing: boolean;
  hasReady: boolean;
}
