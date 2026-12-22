import { Injectable, Module } from '@nestjs/common';
import { DataSource, In, type ObjectLiteral, type EntityTarget } from 'typeorm';
import DataLoader from 'dataloader';
import { Flight } from '../flights/flight.entity.js';
import { Booking } from '../bookings/booking.entity.js';
import { Passenger } from '../passengers/passenger.entity.js';
import { Staff } from '../staff/staff.entity.js';
import { Baggage } from '../baggage/baggage.entity.js';

export function createLoaders(db: DataSource) {
  function byId<T extends ObjectLiteral & { id: string }>(
    entity: EntityTarget<T>,
  ) {
    return new DataLoader<string, T | null>(async (ids) => {
      const rows = await db
        .getRepository(entity)
        .findBy({ id: In([...ids]) } as never);
      const map = new Map(rows.map((row) => [row.id, row]));
      return ids.map((id) => map.get(id) ?? null);
    });
  }
  function byForeignKey<T extends ObjectLiteral>(
    entity: EntityTarget<T>,
    key: keyof T & string,
  ) {
    return new DataLoader<string, T[]>(async (ids) => {
      const rows = await db.getRepository(entity).find({
        where: { [key]: In([...ids]) } as never,
        order: { id: 'ASC' } as never,
      });
      const groups = new Map<string, T[]>();
      for (const row of rows) {
        const value = row[key] as string;
        const group = groups.get(value) ?? [];
        group.push(row);
        groups.set(value, group);
      }
      return ids.map((id) => groups.get(id) ?? []);
    });
  }
  return {
    flight: byId(Flight),
    passenger: byId(Passenger),
    flightBookings: byForeignKey(Booking, 'flightId'),
    passengerBookings: byForeignKey(Booking, 'passengerId'),
    flightStaff: byForeignKey(Staff, 'assignedFlightId'),
    bookingBaggage: byForeignKey(Baggage, 'bookingId'),
    staffByUser: byForeignKey(Staff, 'userId'),
  };
}
export type Loaders = ReturnType<typeof createLoaders>;
@Injectable()
export class LoaderFactory {
  constructor(private readonly db: DataSource) {}
  create() {
    return createLoaders(this.db);
  }
}
@Module({ providers: [LoaderFactory], exports: [LoaderFactory] })
export class DataLoadersModule {}
