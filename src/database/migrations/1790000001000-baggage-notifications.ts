import type { MigrationInterface, QueryRunner } from 'typeorm';

export class BaggageNotifications1790000001000 implements MigrationInterface {
  name = 'BaggageNotifications1790000001000';
  async up(runner: QueryRunner): Promise<void> {
    const schema =
      (runner.connection.options as { schema?: string }).schema ?? 'public';
    const table = (name: string) => `"${schema}"."${name}"`;
    await runner.query(`CREATE TABLE ${table('notifications')} (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(), "userId" uuid NOT NULL REFERENCES ${table('users')}("id") ON DELETE CASCADE,
      "type" varchar NOT NULL, "message" varchar NOT NULL, "createdAt" timestamptz NOT NULL DEFAULT now())`);
    await runner.query(
      `CREATE INDEX "idx_notifications_user" ON ${table('notifications')} ("userId", "createdAt")`,
    );
    await runner.query(`CREATE TABLE ${table('baggage')} (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(), "bookingId" uuid NOT NULL REFERENCES ${table('bookings')}("id") ON DELETE RESTRICT,
      "tagNumber" varchar NOT NULL UNIQUE, "weightKg" double precision NOT NULL CHECK ("weightKg" BETWEEN 0.1 AND 32),
      "status" varchar NOT NULL DEFAULT 'CHECKED_IN' CHECK ("status" IN ('CHECKED_IN','LOADED','IN_TRANSIT','ARRIVED','CLAIMED')),
      "checkedInAt" timestamptz NOT NULL DEFAULT now())`);
    await runner.query(
      `CREATE INDEX "idx_baggage_booking" ON ${table('baggage')} ("bookingId")`,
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
