import type { Channel } from "amqplib";
import { handleOrderCreated } from "./handlers/order-created";
import { handlePaymentFailed } from "./handlers/payment-failed";
import { INVENTORY_QUEUE, PAYMENT_FAILED_QUEUE } from "./messaging/topology";

async function consumeQueue(
  channel: Channel,
  queue: string,
  expectedType: string,
  handler: (event: any) => Promise<void>
) {
  await channel.consume(queue, async (msg) => {
    if (!msg) return;

    let event: any;
    try {
      event = JSON.parse(msg.content.toString());
    } catch {
      // A message that isn't valid JSON can never succeed, so don't retry it.
      console.error(`poison message on ${queue}, sending to dead-letter queue`);
      channel.nack(msg, false, false);
      return;
    }

    try {
      if (event.type === expectedType) {
        await handler(event);
      } else {
        console.warn(`ignoring unexpected event type ${event.type}`);
      }
      channel.ack(msg);
    } catch (err) {
      console.error("handler failed", err);
      // requeue=false sends it to the DLQ. A later step adds retries first.
      channel.nack(msg, false, false);
    }
  });
}

export async function startConsumer(channel: Channel) {
  await consumeQueue(channel, INVENTORY_QUEUE, "order.created", handleOrderCreated);
  await consumeQueue(channel, PAYMENT_FAILED_QUEUE, "payment.failed", handlePaymentFailed);
}