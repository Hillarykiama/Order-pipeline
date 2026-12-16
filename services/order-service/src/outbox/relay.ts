import { EXCHANGE_NAME } from "@op/events";
import { pool } from "../db/pool";
import type { RabbitChannel } from "../messaging/rabbit";

const POLL_INTERVAL_MS = 1000;
const BATCH_SIZE = 50;

function publish(
  channel: RabbitChannel,
  routingKey: string,
  payload: unknown,
  messageId: string,
  correlationId: string
): Promise<void> {
  return new Promise((resolve, reject) => {
    channel.publish(
      EXCHANGE_NAME,
      routingKey,
      Buffer.from(JSON.stringify(payload)),
      {
        persistent: true,
        contentType: "application/json",
        messageId,
        correlationId,
        type: routingKey,
      },
      (err) => (err ? reject(err) : resolve())
    );
  });
}

async function relayOnce(channel: RabbitChannel): Promise<number> {
  const client = await pool.connect();
  let published = 0;
  let failure: unknown;

  try {
    await client.query("BEGIN");

    const { rows } = await client.query(
      `SELECT id, event_type, correlation_id, payload
       FROM outbox
       WHERE published_at IS NULL
       ORDER BY created_at
       LIMIT $1
       FOR UPDATE SKIP LOCKED`,
      [BATCH_SIZE]
    );

    for (const row of rows) {
      try {
        await publish(
          channel,
          row.event_type,
          row.payload,
          row.id,
          row.correlation_id
        );
        await client.query(
          "UPDATE outbox SET published_at = now() WHERE id = $1",
          [row.id]
        );
        published++;
      } catch (err) {
        failure = err;
        break;
      }
    }

    // Commit whatever succeeded, even if a later row failed.
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }

  if (failure) throw failure;
  return published;
}

export function startRelay(channel: RabbitChannel) {
  let running = true;
  let timer: NodeJS.Timeout | undefined;

  const tick = async () => {
    try {
      const count = await relayOnce(channel);
      if (count > 0) console.log(`relay published ${count} event(s)`);
    } catch (err) {
      console.error("relay error", err);
    }
    if (running) timer = setTimeout(tick, POLL_INTERVAL_MS);
  };

  tick();

  return () => {
    running = false;
    if (timer) clearTimeout(timer);
  };
}