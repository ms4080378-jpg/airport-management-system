# Airport Management System

NestJS GraphQL backend for managing flights, passengers, staff and bookings, with authenticated live flight-status updates.

## Technologies and prerequisites

- Node.js 24 and npm.
- TypeScript ESM, NestJS 12, Apollo Server, GraphQL Code First.
- PostgreSQL 17 and TypeORM migrations.
- JWT authentication, bcryptjs, class-validator/class-transformer, DataLoader and graphql-ws.
- Vitest and Supertest. Docker is optional when PostgreSQL is available separately.

## Implemented features

- Flight CRUD: number, departure/destination airport, departure/arrival time, airline, total/available seats and status.
- Bounded pagination and filtering by departure date/time range, destination, airline and status.
- Passenger registration with name, passport number and nationality; private profiles and bookings.
- Staff CRUD, employee ID, job role and optional flight assignment.
- Transactional booking/cancellation, automatic or selected seats, row locks and database uniqueness constraints against duplicate seats and overselling.
- ADMIN, STAFF and PASSENGER permissions; staff access only their assigned flight, passengers only their own personal records.
- JWT login, bcrypt hashing, input validation, sanitized errors and login/signup rate limits.
- Authenticated GraphQL subscriptions for ON_TIME, DELAYED and CANCELED status updates.
- Request-local DataLoader batching, including protected nested relationships and mutation cache invalidation.

Implemented bonus: baggage check-in/tracking with unique tags, weight validation and permissions. An existing private local notification inbox records booking confirmations/status changes; it does not send email or SMS.

## Project structure

```text
src/                 Feature modules, entities, inputs, services and resolvers
  auth/              JWT, password hashing and role guards
  flights/           Flight management and status subscriptions
  passengers/        Passenger accounts and profiles
  staff/             Employee management and assignments
  bookings/          Transactional seat allocation and cancellation
  dataloaders/       Request-local relationship batching
  database/          Configuration, migrations and development seed
  baggage/           Baggage tracking
test/                Unit and isolated PostgreSQL integration tests
database-scripts/    Alternative schema and optional demo SQL
docs/                Postman files, operations and ERD
```

## Installation

```sh
git clone https://github.com/ms4080378-jpg/airport-management-system.git
cd airport-management-system
npm ci
```

Copy `.env.example` to `.env` and fill the empty secret values locally. Do not overwrite an existing environment file or commit credentials.

```sh
node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
```

Use the generated value for `JWT_SECRET`.

| Variable | Purpose |
| --- | --- |
| `NODE_ENV` | `development` locally; `production` for deployment |
| `PORT` | API port, default `3000` |
| `DB_HOST`, `DB_PORT` | PostgreSQL endpoint; example uses `127.0.0.1:5433` |
| `DB_NAME` | Application database, example `airport_management` |
| `DB_USER`, `DB_PASSWORD` | Your local PostgreSQL credentials |
| `DB_SCHEMA` | Existing schema, default `public` |
| `JWT_SECRET` | Random secret of at least 32 bytes |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Local admin creation command only |
| `SEED_PASSWORD` | Optional demo password: 12+ characters, at most 72 UTF-8 bytes |

## Database setup

Use PostgreSQL 17 independently or start the included database service:

```sh
docker compose up -d postgres
```

Compose creates its own project/data volume using your `.env` values. The example host port is 5433; set an available port. Changing credentials does not reset an existing volume. No other application or database is required. Inside an API container, use the database service hostname/network instead of host loopback.

Choose **one** initialization method for a new empty database. `synchronize` is always `false`.

### A. TypeORM migrations (primary)

```sh
npm run build
npm run migration:show
npm run migration:run
```

Migrations create UUID keys, foreign keys, indexes, uniqueness/check constraints and UTC timestamps. Destructive rollback is disabled; use reviewed forward migrations.

### B. SQL through pgAdmin

Create an empty database under your own PostgreSQL account. Open its Query Tool and execute the complete `database-scripts/Database.sql` once. Set the application's `DB_NAME` to that database and `DB_SCHEMA=public`.

The SQL matches the current migrations and baselines their two history rows, including the migration sequence. Enum values use varchar CHECK constraints. PostgreSQL 17 provides `gen_random_uuid()`; no additional extensions or ownership changes are required.

**Do not initialize the same database using both methods.** Running the SQL after migrations, or running initial migrations on a manually created schema without a verified migration history, causes duplicate-table conflicts. This provided SQL records the current history, so subsequent migration runs apply only future migrations. Baseline other SQL imports only after verifying their schema.

### Optional demo data

Set `NODE_ENV=development` and `SEED_PASSWORD` locally:

```sh
npm run seed
```

This transaction inserts 1 admin, 3 staff, 5 passengers, 5 future flights, assignments, 5 bookings, 3 bags and 6 local notifications. Repeat runs do not modify complete fixtures. Partial fixtures/conflicts abort without overwriting existing data, passwords or dates. The command refuses production and databases other than `airport_management` or `airport_management_test`.

Demo emails: `admin@airport.example`, `staff1@airport.example` through `staff3@airport.example`, and `passenger1@airport.example` through `passenger5@airport.example`. All use your local `SEED_PASSWORD`.

Alternatively, `database-scripts/Seed.sql` provides the same fictional fixtures without embedded credentials. Generate a bcrypt hash locally after building:

```sh
node --input-type=module -e "import { ConfigModule } from '@nestjs/config'; import { BcryptPasswordHasher } from './dist/auth/bcrypt-password.hasher.js'; await ConfigModule.forRoot(); const p = process.env.SEED_PASSWORD; if (!p || p.length < 12) throw new Error('Set SEED_PASSWORD locally'); console.log(await new BcryptPasswordHasher().hash(p));"
```

In pgAdmin's same Query Tool session, set the value below, execute the full `Seed.sql`, then reset it. Do not save the generated hash in delivery files.

```sql
SELECT set_config('airport.seed_password_hash', '<generated-bcrypt-hash>', false);
-- Execute Seed.sql in this connection.
RESET airport.seed_password_hash;
```

Use one seed method for initialization. Complete fixtures are unchanged on repetition; neither method repairs partial fixtures by overwriting records.

## Running the application

```sh
npm run start:dev
# Built application:
npm run build
npm run start:prod
```

Set `NODE_ENV=production` for production. GraphQL HTTP endpoint: **http://localhost:3000/graphql**. The development playground is available there; production disables playground/introspection. `{ apiStatus }` is public liveness. A Dockerfile is included for an optional API image: `docker build -t airport-management-api .`; provide database/JWT environment values at runtime and run migrations explicitly before starting.

## Authentication and permissions

Create the first admin by setting `ADMIN_EMAIL` and `ADMIN_PASSWORD` in your local environment and running `npm run admin:create` after build/migrations. Clear the password variable afterwards. Passwords require 12+ characters and at most 72 UTF-8 bytes. The command never promotes/overwrites an existing account. Public registration creates PASSENGER accounts only; admins create STAFF accounts.

Run `login`, then send `Authorization: Bearer <accessToken>`. Tokens expire in 15 minutes; sign in again to renew. Hashes are excluded from GraphQL. New passwords use bcrypt cost 12; existing scrypt hashes remain verifiable.

| Role | Access |
| --- | --- |
| ADMIN | Manage flights, passengers, staff and bookings |
| STAFF | Read own profile/assigned flight; update its status and manage its baggage |
| PASSENGER | Browse upcoming non-canceled flights; read own profile/bookings; book/cancel for self |

Seats are integers from 1 to capacity; one booking per passenger/flight. Cancel bookings before deleting linked flights/passengers, and resolve baggage before deleting a booking. Capacity reductions cannot remove booked seat numbers. A status change preserves bookings. Cancellation restores exactly one seat. Dates are stored in UTC; departure-date filtering uses UTC days.

## GraphQL and Postman

Example authenticated flight query:

```graphql
query {
  flightsList(pagination: { page: 1, limit: 10 }, filter: { destinationAirport: "DXB" }) {
    total
    items { id flightNumber departureTime airline availableSeats status }
  }
}
```

Example passenger booking mutation (use a flight ID returned by the query):

```graphql
mutation Book($flightId: ID!) {
  bookFlight(input: { flightId: $flightId }) {
    id
    seatNumber
    flight { flightNumber availableSeats }
  }
}
```

- [Schema](schema.gql), [operations](docs/operations.graphql), [ERD](docs/erd.md).
- Import [collection](docs/airport-management.postman_collection.json) and [environment](docs/airport-management.postman_environment.json).
- Select `Airport Management Local`, set `baseUrl` and `password` locally, then use **Login Admin**, **Login Staff** or **Login Passenger**.
- Login saves the active and role-specific tokens into the local environment. Create operations save returned IDs. Seed IDs are prefilled; use new records for deletion examples.
- Module folders contain API examples; `Permissions & Validation` contains expected rejection cases. Never export real passwords/tokens into delivery files.

Subscriptions use **ws://localhost:3000/graphql**, subprotocol `graphql-transport-ws`, and connection parameters `{"authorization":"Bearer <token>"}`. Use a GraphQL WebSocket request; the collection's Subscription description contains raw `connection_init`/`subscribe` frames. Trigger `updateFlightStatus` as an admin or assigned staff member. Subscriptions recheck account/assignment on delivery and close on token expiry. Pub/Sub and throttling are per process; this task runs as one API instance.

## Testing

```sh
npm test
npm run test:e2e
npm run lint
npm audit
```

Test commands build compiled ESM first to preserve decorator metadata. Integration tests use real PostgreSQL, HTTP and WebSocket clients, and isolated test databases/schemas. They cover CRUD, filtering/pagination, registration/login, permissions, concurrency/seat uniqueness, cancellation, status subscriptions, SQL batching, baggage, seed idempotency and SQL/migration parity.

Use a PostgreSQL test account with `CREATE DATABASE` permission and the configured `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`. API tests use `airport_management_test` with fresh schemas; SQL tests create separate empty test databases. No development database or existing container/volume is reset or dropped. Test data is retained for diagnosis; test applications/connections are closed afterwards.
