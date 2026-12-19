export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS orders (
  id            UUID PRIMARY KEY,
  customer_id   TEXT        NOT NULL,
  items         JSONB       NOT NULL,
  total_amount  INTEGER     NOT NULL,
  currency      TEXT        NOT NULL,
  status        TEXT        NOT NULL DEFAULT 'PENDING',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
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

CREATE TABLE IF NOT EXISTS processed_messages (
  message_id    UUID PRIMARY KEY,
  processed_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
`;