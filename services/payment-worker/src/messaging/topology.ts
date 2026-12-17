import type { Channel } from "amqplib";
import { EXCHANGE_NAME } from "@op/events";

export const DLX_NAME = "orders.dlx";
export const PAYMENT_QUEUE = "payment.inventory-reserved";
export const PAYMENT_DLQ = "payment.dlq";

export async function setupTopology(channel: Channel) {
  await channel.assertExchange(EXCHANGE_NAME, "topic", { durable: true });
  await channel.assertExchange(DLX_NAME, "direct", { durable: true });

  await channel.assertQueue(PAYMENT_DLQ, { durable: true });
  await channel.bindQueue(PAYMENT_DLQ, DLX_NAME, "payment");

  await channel.assertQueue(PAYMENT_QUEUE, {
    durable: true,
    arguments: {
      "x-dead-letter-exchange": DLX_NAME,
      "x-dead-letter-routing-key": "payment",
    },
  });
  await channel.bindQueue(PAYMENT_QUEUE, EXCHANGE_NAME, "inventory.reserved");
}