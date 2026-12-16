import express from "express";
import { randomUUID } from "node:crypto";
import { createOrder, getOrder } from "./orders/orders.repository";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function createApp() {
  const app = express();
  app.use(express.json());

  app.get("/health/live", (_req, res) => {
    res.json({ status: "alive" });
  });

  app.post("/orders", async (req, res) => {
    const { customerId, items, totalAmount, currency } = req.body ?? {};

    const validItems =
      Array.isArray(items) &&
      items.length > 0 &&
      items.every(
        (i) =>
          typeof i?.sku === "string" &&
          Number.isInteger(i?.quantity) &&
          i.quantity > 0
      );

    if (
      typeof customerId !== "string" ||
      !validItems ||
      !Number.isInteger(totalAmount) ||
      totalAmount <= 0 ||
      typeof currency !== "string"
    ) {
      return res.status(400).json({ error: "invalid order payload" });
    }

    const correlationId = req.header("x-correlation-id") ?? randomUUID();

    try {
      const result = await createOrder(
        { customerId, items, totalAmount, currency },
        correlationId
      );
      res.status(202).json(result);
    } catch (err) {
      console.error("failed to create order", err);
      res.status(500).json({ error: "internal error" });
    }
  });

  app.get("/orders/:id", async (req, res) => {
    if (!UUID_RE.test(req.params.id)) {
      return res.status(400).json({ error: "invalid order id" });
    }
    const order = await getOrder(req.params.id);
    if (!order) return res.status(404).json({ error: "not found" });
    res.json(order);
  });

  return app;
}