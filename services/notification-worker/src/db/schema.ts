export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS notifications (
  id           UUID PRIMARY KEY,
  order_id     UUID        NOT NULL,
  customer_id  TEXT        NOT NULL,
  type         TEXT        NOT NULL,
  message      TEXT        NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS processed_messages (
  message_id    UUID PRIMARY KEY,
  processed_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
`;