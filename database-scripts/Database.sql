-- PostgreSQL 17; run once inside a new, empty database, using the public schema.
-- Matches the two TypeORM migrations listed below; no owner/role/database creation.
-- Enum values use varchar CHECK constraints. UUIDs use built-in gen_random_uuid().
-- No additional extensions or native enum types are required.
BEGIN;
SET LOCAL search_path TO pg_catalog, public;

CREATE TABLE public.migrations (
  id SERIAL NOT NULL,
  timestamp bigint NOT NULL,
  name character varying NOT NULL,
  CONSTRAINT "PK_8c82d7f526340ab734260ea46be" PRIMARY KEY (id)
);

CREATE TABLE "public"."users" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(), "email" varchar NOT NULL UNIQUE,
      "passwordHash" varchar NOT NULL, "role" varchar NOT NULL DEFAULT 'PASSENGER'
      CHECK ("role" IN ('ADMIN','STAFF','PASSENGER')));

CREATE TABLE "public"."flights" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(), "flightNumber" varchar NOT NULL UNIQUE,
      "departureAirport" varchar NOT NULL, "destinationAirport" varchar NOT NULL,
      "departureTime" timestamptz NOT NULL, "arrivalTime" timestamptz NOT NULL, "airline" varchar NOT NULL,
      "totalSeats" integer NOT NULL CHECK ("totalSeats" BETWEEN 1 AND 1000),
      "availableSeats" integer NOT NULL CHECK ("availableSeats" BETWEEN 0 AND "totalSeats"),
      "status" varchar NOT NULL DEFAULT 'ON_TIME' CHECK ("status" IN ('ON_TIME','DELAYED','CANCELED')),
      CHECK ("arrivalTime" > "departureTime"), CHECK ("departureAirport" <> "destinationAirport"));

CREATE TABLE "public"."passengers" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(), "userId" uuid NOT NULL UNIQUE REFERENCES "public"."users"("id") ON DELETE CASCADE,
      "name" varchar NOT NULL, "passportNumber" varchar NOT NULL UNIQUE, "nationality" varchar NOT NULL);

CREATE TABLE "public"."staff" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(), "userId" uuid NOT NULL UNIQUE REFERENCES "public"."users"("id") ON DELETE CASCADE,
      "name" varchar NOT NULL, "employeeId" varchar NOT NULL UNIQUE,
      "staffRole" varchar NOT NULL CHECK ("staffRole" IN ('PILOT','CABIN_CREW','GROUND_STAFF','SECURITY')),
      "assignedFlightId" uuid REFERENCES "public"."flights"("id") ON DELETE SET NULL);

CREATE TABLE "public"."bookings" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      "flightId" uuid NOT NULL REFERENCES "public"."flights"("id") ON DELETE RESTRICT,
      "passengerId" uuid NOT NULL REFERENCES "public"."passengers"("id") ON DELETE RESTRICT,
      "seatNumber" integer NOT NULL CHECK ("seatNumber" > 0), "bookedAt" timestamptz NOT NULL DEFAULT now(),
      UNIQUE ("flightId", "seatNumber"), UNIQUE ("flightId", "passengerId"));

CREATE INDEX "idx_flights_departure" ON "public"."flights" ("departureTime", "id");

CREATE INDEX "idx_flights_destination_airline" ON "public"."flights" ("destinationAirport", "airline");

CREATE INDEX "idx_bookings_passenger" ON "public"."bookings" ("passengerId");

CREATE INDEX "idx_staff_flight" ON "public"."staff" ("assignedFlightId");

CREATE TABLE "public"."notifications" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(), "userId" uuid NOT NULL REFERENCES "public"."users"("id") ON DELETE CASCADE,
      "type" varchar NOT NULL, "message" varchar NOT NULL, "createdAt" timestamptz NOT NULL DEFAULT now());

CREATE INDEX "idx_notifications_user" ON "public"."notifications" ("userId", "createdAt");

CREATE TABLE "public"."baggage" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(), "bookingId" uuid NOT NULL REFERENCES "public"."bookings"("id") ON DELETE RESTRICT,
      "tagNumber" varchar NOT NULL UNIQUE, "weightKg" double precision NOT NULL CHECK ("weightKg" BETWEEN 0.1 AND 32),
      "status" varchar NOT NULL DEFAULT 'CHECKED_IN' CHECK ("status" IN ('CHECKED_IN','LOADED','IN_TRANSIT','ARRIVED','CLAIMED')),
      "checkedInAt" timestamptz NOT NULL DEFAULT now());

CREATE INDEX "idx_baggage_booking" ON "public"."baggage" ("bookingId");

INSERT INTO public.migrations (timestamp, name) VALUES
  (1790000000000, 'InitialAirport1790000000000'),
  (1790000001000, 'BaggageNotifications1790000001000');

COMMIT;
