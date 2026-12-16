import type { Channel } from "amqplib";
import type { OrderCreated } from "@op/events";
import { handleOrderCreated } from "./handlers/order-created";
import { INVENTORY_QUEUE } from "./messaging/topology";

export async function startConsumer(channel: Channel) {
  await channel.consume(INVENTORY_QUEUE, async (msg) => {
    if (!msg) return;

    let event: any;
    try {
      event = JSON.parse(msg.content.toString());
    } catch {
      // A message that isn't valid JSON can never succeed, so don't retry it.
      console.error("poison message, sending to dead-letter queue");
      channel.nack(msg, false, false);
      return;
    }

    try {
      if (event.type === "order.created") {
        await handleOrderCreated(event as OrderCreated);
      } else {
        console.warn(`ignoring unexpected event type ${event.type}`);
      }
      channel.ack(msg);
    } catch (err) {
      console.error("handler failed", err);
      // requeue=false sends it to the DLQ. Step 9 adds retries before this.
      channel.nack(msg, false, false);
    }
  });
}