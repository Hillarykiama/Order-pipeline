import { createEvent } from "@op/events";

const event = createEvent("order.created", {
  orderId: "test-123",
  customerId: "cust-1",
  items: [{ sku: "SKU-1", quantity: 2 }],
  totalAmount: 5000,
  currency: "KES",
});

console.log(event);