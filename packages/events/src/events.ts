import { EventEnvelope } from "./envelope";

// One exchange; the routing key is the event type.
export const EXCHANGE_NAME = "orders.events";

export interface OrderItem {
  sku: string;
  quantity: number;
}

export type OrderCreated = EventEnvelope<
  "order.created",
  {
    orderId: string;
    customerId: string;
    items: OrderItem[];
    totalAmount: number; // in cents, avoids floating point errors
    currency: string;
  }
>;

export type InventoryReserved = EventEnvelope<
  "inventory.reserved",
  {
    orderId: string;
    customerId: string;
    totalAmount: number;
    currency: string;
  }
>;

export type InventoryFailed = EventEnvelope<
  "inventory.failed",
  { orderId: string; customerId: string; reason: string }
>;

export type PaymentSucceeded = EventEnvelope<
  "payment.succeeded",
  { orderId: string; customerId: string; paymentId: string }
>;

export type PaymentFailed = EventEnvelope<
  "payment.failed",
  { orderId: string; customerId: string; reason: string }
>;
export type OrderEvent =
  | OrderCreated
  | InventoryReserved
  | InventoryFailed
  | PaymentSucceeded
  | PaymentFailed;