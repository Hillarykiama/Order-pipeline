import { randomUUID } from "node:crypto";

export type ChargeResult =
  | { ok: true; paymentId: string }
  | { ok: false; reason: string };

export async function chargeCustomer(input: {
  orderId: string;
  customerId: string;
  amount: number;
  currency: string;
}): Promise<ChargeResult> {
  await new Promise((r) => setTimeout(r, 300)); // pretend network latency

  if (input.customerId.startsWith("fail")) {
    return { ok: false, reason: "card declined" };
  }
  return { ok: true, paymentId: randomUUID() };
}