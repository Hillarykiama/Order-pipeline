import { randomUUID } from "node:crypto";

export interface EventEnvelope<TType extends string, TData> {
  id: string;
  type: TType;
  version: number;
  correlationId: string;
  occurredAt: string;
  data: TData;
}

export function createEvent<TType extends string, TData>(
  type: TType,
  data: TData,
  correlationId: string = randomUUID(),
  version = 1
): EventEnvelope<TType, TData> {
  return {
    id: randomUUID(),
    type,
    version,
    correlationId,
    occurredAt: new Date().toISOString(),
    data,
  };
}