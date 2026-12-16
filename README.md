# Order Pipeline

An event-driven order fulfilment system built with RabbitMQ and background workers. Services never call each other directly. They communicate through events, and each service owns its own database.

**Stack:** Node.js, TypeScript, RabbitMQ, PostgreSQL, Docker Compose, npm workspaces

## Architecture

```
                         orders.events (topic exchange)
                                    |
  Client --> order-service ----> [order.created] ----> inventory-worker
              (HTTP API)                                    |
                 |                                          v
            orders DB                          [inventory.reserved / inventory.failed]
         (orders + outbox)                                  |
                                                            v
                                                     payment-worker      (planned)
                                                            |
                                                            v
                                              [payment.succeeded / payment.failed]
                                                            |
                                                            v
                                                  notification-worker    (planned)
```

Each service writes its state change and its outgoing event to the database in **one transaction** (the outbox pattern). A relay loop then publishes unsent events to RabbitMQ.

## Patterns demonstrated

- **Transactional outbox:** an order and its `order.created` event are saved atomically, so an event is never lost.
- **At-least-once delivery with idempotent consumers:** duplicate messages are detected via a `processed_messages` table and skipped.
- **Dead-letter queues:** messages a worker rejects are rerouted to a DLQ through a dead-letter exchange.
- **Event envelope:** every message carries `id`, `type`, `version`, `correlationId` and `occurredAt`.
- **Atomic stock reservation:** all-or-nothing using a savepoint, with sorted row locking to avoid deadlocks.
- **Database per service:** `orders`, `inventory` (and `payments` next) are separate databases.

## Project structure

```
order-pipeline/
  docker-compose.yml          RabbitMQ + PostgreSQL
  tsconfig.base.json          shared TypeScript config
  packages/
    events/                   shared event envelope and event types
  services/
    order-service/            HTTP API, orders DB, outbox relay
    inventory-worker/         consumes order.created, reserves stock, outbox relay
    payment-worker/           (planned)
    notification-worker/      (planned)
```

## Prerequisites

- Node.js 20 or newer
- Docker with Compose v2

## Getting started

**1. Install dependencies**

```bash
npm install
npm run build
```

**2. Start the infrastructure**

```bash
docker compose up -d
docker compose ps        # both containers should show "healthy"
```

| Service    | URL / port                                   | Local credentials         |
|------------|----------------------------------------------|---------------------------|
| RabbitMQ   | amqp://localhost:5672                        | `app` / `app_password`    |
| RabbitMQ UI| http://localhost:15672                       | `app` / `app_password`    |
| PostgreSQL | localhost:5433                               | `app` / `app_password`    |

These credentials are for local development only. Do not reuse them anywhere else.

**3. Create the databases and run migrations**

The `orders` database is created by Compose. Create the others once:

```bash
docker exec -it op-postgres psql -U app -d postgres -c "CREATE DATABASE inventory;"

npm run migrate -w @op/order-service
npm run migrate -w @op/inventory-worker
npm run seed -w @op/inventory-worker
```

The seed adds stock: `SKU-1` (100), `SKU-2` (50), `SKU-3` (5).

**4. Run the services**

Run each in its own terminal:

```bash
npm run dev -w @op/order-service
npm run dev -w @op/inventory-worker
```

## Try it

Create an order (PowerShell):

```powershell
$body = @{
  customerId  = "cust-1"
  items       = @(@{ sku = "SKU-1"; quantity = 2 })
  totalAmount = 5000
  currency    = "KES"
} | ConvertTo-Json -Depth 5

Invoke-RestMethod -Method Post -Uri http://localhost:3000/orders -ContentType "application/json" -Body $body
```

Or with curl:

```bash
curl -i -X POST http://localhost:3000/orders \
  -H "Content-Type: application/json" \
  -d '{"customerId":"cust-1","items":[{"sku":"SKU-1","quantity":2}],"totalAmount":5000,"currency":"KES"}'
```

The API replies `202 Accepted` with an `orderId`. The worker logs `inventory.reserved`, and `SKU-1` stock drops by 2.

Order more than is available (for example 10 units of `SKU-3`) to see `inventory.failed` with no stock change.

Inspect the data:

```bash
docker exec -it op-postgres psql -U app -d inventory -P pager=off \
  -c "SELECT * FROM stock;" \
  -c "SELECT order_id, sku, quantity FROM reservations;" \
  -c "SELECT event_type, published_at FROM outbox;"
```

## API

| Method | Path               | Description                                   |
|--------|--------------------|-----------------------------------------------|
| POST   | `/orders`          | Create an order. Returns `202` and `orderId`. |
| GET    | `/orders/:id`      | Fetch an order.                               |
| GET    | `/health/live`     | Liveness check.                               |

An optional `x-correlation-id` header is propagated through every event for tracing.

## Events

| Event                | Published by      | Consumed by      |
|----------------------|-------------------|------------------|
| `order.created`      | order-service     | inventory-worker |
| `inventory.reserved` | inventory-worker  | payment-worker (planned) |
| `inventory.failed`   | inventory-worker  | (planned)        |
| `payment.succeeded`  | payment-worker (planned) | order-service, notifications (planned) |
| `payment.failed`     | payment-worker (planned) | inventory-worker (release stock), notifications (planned) |

## Roadmap

- [x] Docker Compose infrastructure (RabbitMQ, PostgreSQL)
- [x] Monorepo with shared events package
- [x] order-service with transactional outbox and relay
- [x] inventory-worker: consumer, DLQ, idempotent reservation, outbox relay
- [ ] payment-worker with simulated payment provider
- [ ] Retries with delay queues and backoff before dead-lettering
- [ ] notification-worker
- [ ] Saga compensation (release stock when payment fails)
- [ ] Order status updates driven by events
- [ ] Logging, correlation ids and failure drills (kill workers, duplicates, poison messages)
- [ ] Dockerfiles per service and a CI/CD pipeline (tests, image scan, registry push, Kubernetes deploy, rollback)

## Known simplifications

- The relay logic is duplicated across services. It can move into a shared package later.
- Credentials are hardcoded for local development and will move to environment variables before deployment.
- There are no automated tests yet.

## License

MIT
