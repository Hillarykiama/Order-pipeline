export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS payments (
  id              UUID PRIMARY KEY,
  order_id        UUID        NOT NULL UNIQUE,
  amount          INTEGER     NOT NULL,
  currency        TEXT        NOT NULL,
  status          TEXT        NOT NULL,
  failure_reason  TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS processed_messages (
  message_id    UUID PRIMARY KEY,
  processed_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS outbox (
  id              UUID PRIMARY KEY,
  event_type      TEXT        NOT NULL,
  correlation_id  UUID        NOT NULL,
  payload         JSONB       NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  published_at    TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS outbox_unpublished_idx
  ON outbox (created_at)
  WHERE published_at IS NULL;
`;