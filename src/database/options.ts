import { ConfigService } from '@nestjs/config';
import type { DataSourceOptions } from 'typeorm';
import { User } from '../users/user.entity.js';
import { Flight } from '../flights/flight.entity.js';
import { Passenger } from '../passengers/passenger.entity.js';
import { Staff } from '../staff/staff.entity.js';
import { Booking } from '../bookings/booking.entity.js';
import { InitialAirport1790000000000 } from './migrations/1790000000000-initial-airport.js';
import { BaggageNotifications1790000001000 } from './migrations/1790000001000-baggage-notifications.js';
import { Baggage } from '../baggage/baggage.entity.js';
import { Notification } from '../notifications/notification.entity.js';

export const entities = [
  User,
  Flight,
  Passenger,
  Staff,
  Booking,
  Baggage,
  Notification,
];
export function databaseOptions(config: ConfigService): DataSourceOptions {
  const schema = config.get<string>('DB_SCHEMA', 'public');
  if (!/^[a-z][a-z0-9_]*$/.test(schema)) throw new Error('Invalid DB_SCHEMA');
  return {
    type: 'postgres',
    installExtensions: false,
    host: config.getOrThrow<string>('DB_HOST'),
    port: Number(config.get<string>('DB_PORT', '5432')),
    database: config.getOrThrow<string>('DB_NAME'),
    username: config.getOrThrow<string>('DB_USER'),
    password: config.getOrThrow<string>('DB_PASSWORD'),
    schema,
    entities,
    migrations: [
      InitialAirport1790000000000,
      BaggageNotifications1790000001000,
    ],
    synchronize: false,
    migrationsRun: false,
  };
}
