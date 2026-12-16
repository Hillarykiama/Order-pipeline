import { createApp } from "./app";
import { pool } from "./db/pool";
import { connectRabbit } from "./messaging/rabbit";
import { startRelay } from "./outbox/relay";

const port = Number(process.env.PORT ?? 3000);

async function main() {
  const { connection, channel } = await connectRabbit();
  const stopRelay = startRelay(channel);

  const server = createApp().listen(port, () => {
    console.log(`order-service listening on ${port}`);
  });

  const shutdown = async () => {
    console.log("shutting down");
    stopRelay();
    server.close();
    await channel.close();
    await connection.close();
    await pool.end();
    process.exit(0);
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((err) => {
  console.error("failed to start", err);
  process.exit(1);
});