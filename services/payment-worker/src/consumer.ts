import type { Channel } from "amqplib";
import type { InventoryReserved } from "@op/events";
import { handleInventoryReserved } from "./handlers/inventory-reserved";
import { PAYMENT_QUEUE } from "./messaging/topology";

export async function startConsumer(channel: Channel) {
  await channel.consume(PAYMENT_QUEUE, async (msg) => {
    if (!msg) return;

    let event: any;
    try {
      event = JSON.parse(msg.content.toString());
    } catch {
      console.error("poison message, sending to dead-letter queue");
      channel.nack(msg, false, false);
      return;
    }

    try {
      if (event.type === "inventory.reserved") {
        await handleInventoryReserved(event as InventoryReserved);
      } else {
        console.warn(`ignoring unexpected event type ${event.type}`);
      }
      channel.ack(msg);
    } catch (err) {
      console.error("handler failed", err);
      channel.nack(msg, false, false);
    }
  });
}