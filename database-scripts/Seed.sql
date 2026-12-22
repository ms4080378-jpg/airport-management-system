-- Optional demo fixtures only; no fixed passwords, hashes or external delivery.
-- Supply airport.seed_password_hash in this session (bcrypt cost 12); see README.
-- Complete fixtures are left unchanged; partial fixtures/conflicts abort atomically.
BEGIN;
SET LOCAL search_path TO pg_catalog, public;
SELECT pg_advisory_xact_lock(1790000000);

DO $seed$
DECLARE
  v_password_hash text := current_setting('airport.seed_password_hash', true);
  v_present integer;
BEGIN
  SELECT (SELECT count(*) FROM public."users" WHERE id IN ('a1700000-0000-4000-8000-000000000001', 'a1700000-0000-4000-8000-000000000002', 'a1700000-0000-4000-8000-000000000003', 'a1700000-0000-4000-8000-000000000004', 'a1700000-0000-4000-8000-000000000005', 'a1700000-0000-4000-8000-000000000006', 'a1700000-0000-4000-8000-000000000007', 'a1700000-0000-4000-8000-000000000008', 'a1700000-0000-4000-8000-000000000009'))
    + (SELECT count(*) FROM public."flights" WHERE id IN ('a1700000-0000-4000-8000-000000000100', 'a1700000-0000-4000-8000-000000000101', 'a1700000-0000-4000-8000-000000000102', 'a1700000-0000-4000-8000-000000000103', 'a1700000-0000-4000-8000-000000000104'))
    + (SELECT count(*) FROM public."passengers" WHERE id IN ('a1700000-0000-4000-8000-000000000200', 'a1700000-0000-4000-8000-000000000201', 'a1700000-0000-4000-8000-000000000202', 'a1700000-0000-4000-8000-000000000203', 'a1700000-0000-4000-8000-000000000204'))
    + (SELECT count(*) FROM public."staff" WHERE id IN ('a1700000-0000-4000-8000-000000000300', 'a1700000-0000-4000-8000-000000000301', 'a1700000-0000-4000-8000-000000000302'))
    + (SELECT count(*) FROM public."bookings" WHERE id IN ('a1700000-0000-4000-8000-000000000400', 'a1700000-0000-4000-8000-000000000401', 'a1700000-0000-4000-8000-000000000402', 'a1700000-0000-4000-8000-000000000403', 'a1700000-0000-4000-8000-000000000404'))
    + (SELECT count(*) FROM public."notifications" WHERE id IN ('a1700000-0000-4000-8000-000000000600', 'a1700000-0000-4000-8000-000000000601', 'a1700000-0000-4000-8000-000000000602', 'a1700000-0000-4000-8000-000000000603', 'a1700000-0000-4000-8000-000000000604', 'a1700000-0000-4000-8000-000000000605'))
    + (SELECT count(*) FROM public."baggage" WHERE id IN ('a1700000-0000-4000-8000-000000000500', 'a1700000-0000-4000-8000-000000000501', 'a1700000-0000-4000-8000-000000000502'))
  INTO v_present;

  IF v_present = 36 THEN
    RETURN;
  ELSIF v_present <> 0 THEN
    RAISE EXCEPTION 'Partial demo fixture exists; existing records were not modified';
  END IF;

  IF v_password_hash IS NULL OR v_password_hash !~ '^[$]2[aby][$]12[$][./A-Za-z0-9]{53}$' THEN
    RAISE EXCEPTION 'Set airport.seed_password_hash to a runtime-generated bcrypt cost-12 hash before running Seed.sql';
  END IF;

  INSERT INTO public."users" ("id", "email", "passwordHash", "role")
  VALUES ('a1700000-0000-4000-8000-000000000001', 'admin@airport.example', v_password_hash, 'ADMIN');

  INSERT INTO public."users" ("id", "email", "passwordHash", "role")
  VALUES ('a1700000-0000-4000-8000-000000000002', 'staff1@airport.example', v_password_hash, 'STAFF');

  INSERT INTO public."users" ("id", "email", "passwordHash", "role")
  VALUES ('a1700000-0000-4000-8000-000000000003', 'staff2@airport.example', v_password_hash, 'STAFF');

  INSERT INTO public."users" ("id", "email", "passwordHash", "role")
  VALUES ('a1700000-0000-4000-8000-000000000004', 'staff3@airport.example', v_password_hash, 'STAFF');

  INSERT INTO public."users" ("id", "email", "passwordHash", "role")
  VALUES ('a1700000-0000-4000-8000-000000000005', 'passenger1@airport.example', v_password_hash, 'PASSENGER');

  INSERT INTO public."users" ("id", "email", "passwordHash", "role")
  VALUES ('a1700000-0000-4000-8000-000000000006', 'passenger2@airport.example', v_password_hash, 'PASSENGER');

  INSERT INTO public."users" ("id", "email", "passwordHash", "role")
  VALUES ('a1700000-0000-4000-8000-000000000007', 'passenger3@airport.example', v_password_hash, 'PASSENGER');

  INSERT INTO public."users" ("id", "email", "passwordHash", "role")
  VALUES ('a1700000-0000-4000-8000-000000000008', 'passenger4@airport.example', v_password_hash, 'PASSENGER');

  INSERT INTO public."users" ("id", "email", "passwordHash", "role")
  VALUES ('a1700000-0000-4000-8000-000000000009', 'passenger5@airport.example', v_password_hash, 'PASSENGER');

  INSERT INTO public."flights" ("id", "flightNumber", "departureAirport", "destinationAirport", "departureTime", "arrivalTime", "airline", "totalSeats", "availableSeats", "status")
  VALUES ('a1700000-0000-4000-8000-000000000100', 'DEMO101', 'CAI', 'DXB', CURRENT_TIMESTAMP + INTERVAL '7 days', CURRENT_TIMESTAMP + INTERVAL '7 days 3 hours', 'Example Air', 30, 28, 'ON_TIME');

  INSERT INTO public."flights" ("id", "flightNumber", "departureAirport", "destinationAirport", "departureTime", "arrivalTime", "airline", "totalSeats", "availableSeats", "status")
  VALUES ('a1700000-0000-4000-8000-000000000101', 'DEMO102', 'DXB', 'LHR', CURRENT_TIMESTAMP + INTERVAL '8 days', CURRENT_TIMESTAMP + INTERVAL '8 days 3 hours', 'Demo Airways', 40, 39, 'DELAYED');

  INSERT INTO public."flights" ("id", "flightNumber", "departureAirport", "destinationAirport", "departureTime", "arrivalTime", "airline", "totalSeats", "availableSeats", "status")
  VALUES ('a1700000-0000-4000-8000-000000000102', 'DEMO103', 'LHR', 'CDG', CURRENT_TIMESTAMP + INTERVAL '9 days', CURRENT_TIMESTAMP + INTERVAL '9 days 3 hours', 'Example Air', 50, 49, 'ON_TIME');

  INSERT INTO public."flights" ("id", "flightNumber", "departureAirport", "destinationAirport", "departureTime", "arrivalTime", "airline", "totalSeats", "availableSeats", "status")
  VALUES ('a1700000-0000-4000-8000-000000000103', 'DEMO104', 'CDG', 'CAI', CURRENT_TIMESTAMP + INTERVAL '10 days', CURRENT_TIMESTAMP + INTERVAL '10 days 3 hours', 'Demo Airways', 60, 59, 'ON_TIME');

  INSERT INTO public."flights" ("id", "flightNumber", "departureAirport", "destinationAirport", "departureTime", "arrivalTime", "airline", "totalSeats", "availableSeats", "status")
  VALUES ('a1700000-0000-4000-8000-000000000104', 'DEMO105', 'CAI', 'JED', CURRENT_TIMESTAMP + INTERVAL '11 days', CURRENT_TIMESTAMP + INTERVAL '11 days 3 hours', 'Example Air', 70, 70, 'CANCELED');

  INSERT INTO public."passengers" ("id", "userId", "name", "passportNumber", "nationality")
  VALUES ('a1700000-0000-4000-8000-000000000200', 'a1700000-0000-4000-8000-000000000005', 'Demo Passenger 1', 'DEMO0001', 'Egyptian');

  INSERT INTO public."passengers" ("id", "userId", "name", "passportNumber", "nationality")
  VALUES ('a1700000-0000-4000-8000-000000000201', 'a1700000-0000-4000-8000-000000000006', 'Demo Passenger 2', 'DEMO0002', 'British');

  INSERT INTO public."passengers" ("id", "userId", "name", "passportNumber", "nationality")
  VALUES ('a1700000-0000-4000-8000-000000000202', 'a1700000-0000-4000-8000-000000000007', 'Demo Passenger 3', 'DEMO0003', 'French');

  INSERT INTO public."passengers" ("id", "userId", "name", "passportNumber", "nationality")
  VALUES ('a1700000-0000-4000-8000-000000000203', 'a1700000-0000-4000-8000-000000000008', 'Demo Passenger 4', 'DEMO0004', 'Emirati');

  INSERT INTO public."passengers" ("id", "userId", "name", "passportNumber", "nationality")
  VALUES ('a1700000-0000-4000-8000-000000000204', 'a1700000-0000-4000-8000-000000000009', 'Demo Passenger 5', 'DEMO0005', 'Saudi');

  INSERT INTO public."staff" ("id", "userId", "name", "employeeId", "staffRole", "assignedFlightId")
  VALUES ('a1700000-0000-4000-8000-000000000300', 'a1700000-0000-4000-8000-000000000002', 'Demo Staff 1', 'DEMO-EMP-1', 'PILOT', 'a1700000-0000-4000-8000-000000000100');

  INSERT INTO public."staff" ("id", "userId", "name", "employeeId", "staffRole", "assignedFlightId")
  VALUES ('a1700000-0000-4000-8000-000000000301', 'a1700000-0000-4000-8000-000000000003', 'Demo Staff 2', 'DEMO-EMP-2', 'CABIN_CREW', 'a1700000-0000-4000-8000-000000000101');

  INSERT INTO public."staff" ("id", "userId", "name", "employeeId", "staffRole", "assignedFlightId")
  VALUES ('a1700000-0000-4000-8000-000000000302', 'a1700000-0000-4000-8000-000000000004', 'Demo Staff 3', 'DEMO-EMP-3', 'GROUND_STAFF', 'a1700000-0000-4000-8000-000000000102');

  INSERT INTO public."bookings" ("id", "flightId", "passengerId", "seatNumber")
  VALUES ('a1700000-0000-4000-8000-000000000400', 'a1700000-0000-4000-8000-000000000100', 'a1700000-0000-4000-8000-000000000200', 1);

  INSERT INTO public."notifications" ("id", "userId", "type", "message")
  VALUES ('a1700000-0000-4000-8000-000000000600', 'a1700000-0000-4000-8000-000000000005', 'BOOKING_CONFIRMED', 'Demo booking confirmed for DEMO101, seat 1.');

  INSERT INTO public."bookings" ("id", "flightId", "passengerId", "seatNumber")
  VALUES ('a1700000-0000-4000-8000-000000000401', 'a1700000-0000-4000-8000-000000000101', 'a1700000-0000-4000-8000-000000000201', 3);

  INSERT INTO public."notifications" ("id", "userId", "type", "message")
  VALUES ('a1700000-0000-4000-8000-000000000601', 'a1700000-0000-4000-8000-000000000006', 'BOOKING_CONFIRMED', 'Demo booking confirmed for DEMO102, seat 3.');

  INSERT INTO public."bookings" ("id", "flightId", "passengerId", "seatNumber")
  VALUES ('a1700000-0000-4000-8000-000000000402', 'a1700000-0000-4000-8000-000000000102', 'a1700000-0000-4000-8000-000000000202', 4);

  INSERT INTO public."notifications" ("id", "userId", "type", "message")
  VALUES ('a1700000-0000-4000-8000-000000000602', 'a1700000-0000-4000-8000-000000000007', 'BOOKING_CONFIRMED', 'Demo booking confirmed for DEMO103, seat 4.');

  INSERT INTO public."bookings" ("id", "flightId", "passengerId", "seatNumber")
  VALUES ('a1700000-0000-4000-8000-000000000403', 'a1700000-0000-4000-8000-000000000103', 'a1700000-0000-4000-8000-000000000203', 5);

  INSERT INTO public."notifications" ("id", "userId", "type", "message")
  VALUES ('a1700000-0000-4000-8000-000000000603', 'a1700000-0000-4000-8000-000000000008', 'BOOKING_CONFIRMED', 'Demo booking confirmed for DEMO104, seat 5.');

  INSERT INTO public."bookings" ("id", "flightId", "passengerId", "seatNumber")
  VALUES ('a1700000-0000-4000-8000-000000000404', 'a1700000-0000-4000-8000-000000000100', 'a1700000-0000-4000-8000-000000000204', 2);

  INSERT INTO public."notifications" ("id", "userId", "type", "message")
  VALUES ('a1700000-0000-4000-8000-000000000604', 'a1700000-0000-4000-8000-000000000009', 'BOOKING_CONFIRMED', 'Demo booking confirmed for DEMO101, seat 2.');

  INSERT INTO public."baggage" ("id", "bookingId", "tagNumber", "weightKg", "status")
  VALUES ('a1700000-0000-4000-8000-000000000500', 'a1700000-0000-4000-8000-000000000400', 'DEMO-BAG-1', 20, 'CHECKED_IN');

  INSERT INTO public."baggage" ("id", "bookingId", "tagNumber", "weightKg", "status")
  VALUES ('a1700000-0000-4000-8000-000000000501', 'a1700000-0000-4000-8000-000000000401', 'DEMO-BAG-2', 21, 'CHECKED_IN');

  INSERT INTO public."baggage" ("id", "bookingId", "tagNumber", "weightKg", "status")
  VALUES ('a1700000-0000-4000-8000-000000000502', 'a1700000-0000-4000-8000-000000000402', 'DEMO-BAG-3', 22, 'CHECKED_IN');

  INSERT INTO public."notifications" ("id", "userId", "type", "message")
  VALUES ('a1700000-0000-4000-8000-000000000605', 'a1700000-0000-4000-8000-000000000006', 'FLIGHT_STATUS_CHANGED', 'Demo flight DEMO102 is DELAYED.');
END;
$seed$;

COMMIT;
