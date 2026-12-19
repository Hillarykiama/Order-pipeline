import type { Channel, ConsumeMessage } from "amqplib";
import { handleOrderCreated } from "./handlers/order-created";
import { handlePaymentFailed } from "./handlers/payment-failed";
import {
  INVENTORY_QUEUE,
  PAYMENT_FAILED_QUEUE,
  RETRY_DELAY_MS,
  retryQueueFor,
} from "./messaging/topology";

const MAX_RETRIES = 3;

function retryCount(msg: ConsumeMessage): number {
  const value = msg.properties.headers?.["x-retry-count"];
  return typeof value === "number" ? value : 0;
}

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
      // Invalid JSON can never succeed, so skip retries and dead-letter it.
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
      const attempts = retryCount(msg);

      if (attempts < MAX_RETRIES) {
        // Park the message in this queue's retry queue; it returns after the delay.
        channel.sendToQueue(retryQueueFor(queue), msg.content, {
          persistent: true,
          contentType: "application/json",
          headers: { "x-retry-count": attempts + 1 },
        });
        channel.ack(msg);
        console.warn(
          `handler failed on ${queue}, retry ${attempts + 1}/${MAX_RETRIES} in ${RETRY_DELAY_MS / 1000}s`,
          err
        );
      } else {
        console.error(
          `giving up on ${queue} after ${MAX_RETRIES} retries, dead-lettering`,
          err
        );
        channel.nack(msg, false, false);
      }
    }
  });
}

export async function startConsumer(channel: Channel) {
  await consumeQueue(channel, INVENTORY_QUEUE, "order.created", handleOrderCreated);
  await consumeQueue(channel, PAYMENT_FAILED_QUEUE, "payment.failed", handlePaymentFailed);
}