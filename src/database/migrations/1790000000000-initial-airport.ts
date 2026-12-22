import type { MigrationInterface, QueryRunner } from 'typeorm';

export class InitialAirport1790000000000 implements MigrationInterface {
  name = 'InitialAirport1790000000000';
  async up(runner: QueryRunner): Promise<void> {
    const schema =
      (runner.connection.options as { schema?: string }).schema ?? 'public';
    const table = (name: string) => `"${schema}"."${name}"`;
    await runner.query(`CREATE TABLE ${table('users')} (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(), "email" varchar NOT NULL UNIQUE,
      "passwordHash" varchar NOT NULL, "role" varchar NOT NULL DEFAULT 'PASSENGER'
      CHECK ("role" IN ('ADMIN','STAFF','PASSENGER')))`);
    await runner.query(`CREATE TABLE ${table('flights')} (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(), "flightNumber" varchar NOT NULL UNIQUE,
      "departureAirport" varchar NOT NULL, "destinationAirport" varchar NOT NULL,
      "departureTime" timestamptz NOT NULL, "arrivalTime" timestamptz NOT NULL, "airline" varchar NOT NULL,
      "totalSeats" integer NOT NULL CHECK ("totalSeats" BETWEEN 1 AND 1000),
      "availableSeats" integer NOT NULL CHECK ("availableSeats" BETWEEN 0 AND "totalSeats"),
      "status" varchar NOT NULL DEFAULT 'ON_TIME' CHECK ("status" IN ('ON_TIME','DELAYED','CANCELED')),
      CHECK ("arrivalTime" > "departureTime"), CHECK ("departureAirport" <> "destinationAirport"))`);
    await runner.query(`CREATE TABLE ${table('passengers')} (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(), "userId" uuid NOT NULL UNIQUE REFERENCES ${table('users')}("id") ON DELETE CASCADE,
      "name" varchar NOT NULL, "passportNumber" varchar NOT NULL UNIQUE, "nationality" varchar NOT NULL)`);
    await runner.query(`CREATE TABLE ${table('staff')} (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(), "userId" uuid NOT NULL UNIQUE REFERENCES ${table('users')}("id") ON DELETE CASCADE,
      "name" varchar NOT NULL, "employeeId" varchar NOT NULL UNIQUE,
      "staffRole" varchar NOT NULL CHECK ("staffRole" IN ('PILOT','CABIN_CREW','GROUND_STAFF','SECURITY')),
      "assignedFlightId" uuid REFERENCES ${table('flights')}("id") ON DELETE SET NULL)`);
    await runner.query(`CREATE TABLE ${table('bookings')} (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      "flightId" uuid NOT NULL REFERENCES ${table('flights')}("id") ON DELETE RESTRICT,
      "passengerId" uuid NOT NULL REFERENCES ${table('passengers')}("id") ON DELETE RESTRICT,
      "seatNumber" integer NOT NULL CHECK ("seatNumber" > 0), "bookedAt" timestamptz NOT NULL DEFAULT now(),
      UNIQUE ("flightId", "seatNumber"), UNIQUE ("flightId", "passengerId"))`);
    await runner.query(
      `CREATE INDEX "idx_flights_departure" ON ${table('flights')} ("departureTime", "id")`,
    );
    await runner.query(
      `CREATE INDEX "idx_flights_destination_airline" ON ${table('flights')} ("destinationAirport", "airline")`,
    );
    await runner.query(
      `CREATE INDEX "idx_bookings_passenger" ON ${table('bookings')} ("passengerId")`,
    );
    await runner.query(
      `CREATE INDEX "idx_staff_flight" ON ${table('staff')} ("assignedFlightId")`,
    );
  }
  down(): Promise<void> {
    return Promise.reject(
      new Error(
        'Destructive rollback is disabled. Use a reviewed forward migration.',
      ),
    );
  }
}
