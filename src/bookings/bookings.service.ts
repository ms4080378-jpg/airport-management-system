import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Booking } from './booking.entity.js';
import { Flight } from '../flights/flight.entity.js';
import { Passenger } from '../passengers/passenger.entity.js';
import { FlightStatus, UserRole } from '../common/enums.js';
import { AccessService } from '../common/access.service.js';
import { databaseError } from '../common/database-error.js';
import type { User } from '../users/user.entity.js';
import type { BookFlightInput, PaginationInput } from '../common/inputs.js';
import { recordNotifications } from '../notifications/notifications.module.js';

@Injectable()
export class BookingsService {
  constructor(
    @InjectRepository(Booking) private readonly bookings: Repository<Booking>,
    private readonly db: DataSource,
    private readonly access: AccessService,
  ) {}
  async book(input: BookFlightInput, user: User): Promise<Booking> {
    if (user.role === UserRole.STAFF)
      throw new ForbiddenException('Staff cannot book flights');
    if (user.role === UserRole.ADMIN && !input.passengerId)
      throw new BadRequestException('Admin must specify passengerId');
    const profile = await this.access.passenger(user, input.passengerId);
    try {
      return await this.db.transaction(async (manager) => {
        const flights = manager.getRepository(Flight);
        const flight = await flights.findOne({
          where: { id: input.flightId },
          lock: { mode: 'pessimistic_write' },
        });
        if (!flight) throw new NotFoundException('Flight not found');
        if (flight.status === FlightStatus.CANCELED)
          throw new ConflictException('Cannot book a canceled flight');
        if (flight.departureTime <= new Date())
          throw new ConflictException('Flight has already departed');
        if (flight.availableSeats === 0)
          throw new ConflictException('Flight is fully booked');
        if (
          !(await manager
            .getRepository(Passenger)
            .findOne({
              where: { id: profile.id },
              lock: { mode: 'pessimistic_read' },
            }))
        )
          throw new NotFoundException('Passenger not found');
        const bookings = manager.getRepository(Booking);
        const taken = await bookings.find({
          where: { flightId: flight.id },
          select: { seatNumber: true, passengerId: true },
        });
        if (taken.some((booking) => booking.passengerId === profile.id))
          throw new ConflictException('Passenger already booked this flight');
        const seats = new Set(taken.map((booking) => booking.seatNumber));
        let seatNumber = input.seatNumber;
        if (seatNumber === undefined) {
          seatNumber = 1;
          while (seats.has(seatNumber)) seatNumber++;
        }
        if (seatNumber > flight.totalSeats || seatNumber < 1)
          throw new BadRequestException(
            'Seat number is outside flight capacity',
          );
        if (seats.has(seatNumber))
          throw new ConflictException('Seat is already booked');
        const booking = await bookings.save(
          bookings.create({
            flightId: flight.id,
            passengerId: profile.id,
            seatNumber,
          }),
        );
        await flights.update(flight.id, {
          availableSeats: flight.availableSeats - 1,
        });
        await recordNotifications(
          manager,
          [profile.userId],
          'BOOKING_CONFIRMED',
          `Booking confirmed for flight ${flight.flightNumber}, seat ${seatNumber}.`,
        );
        return booking;
      });
    } catch (error) {
      databaseError(error);
    }
  }
  async list(user: User, pagination: PaginationInput): Promise<Booking[]> {
    let where = {};
    if (user.role === UserRole.PASSENGER)
      where = { passengerId: (await this.access.passenger(user)).id };
    if (user.role === UserRole.STAFF) {
      const flightId = await this.access.assignedFlight(user);
      if (!flightId) return [];
      where = { flightId };
    }
    return this.bookings.find({
      where,
      order: { bookedAt: 'DESC', id: 'ASC' },
      skip: (pagination.page - 1) * pagination.limit,
      take: pagination.limit,
    });
  }
  async cancel(id: string, user: User): Promise<boolean> {
    if (user.role === UserRole.STAFF)
      throw new ForbiddenException('Staff cannot cancel bookings');
    const existing = await this.bookings.findOneBy({ id });
    if (!existing) throw new NotFoundException('Booking not found');
    if (user.role !== UserRole.ADMIN)
      await this.access.passenger(user, existing.passengerId);
    return this.db
      .transaction(async (manager) => {
        const flight = await manager
          .getRepository(Flight)
          .findOne({
            where: { id: existing.flightId },
            lock: { mode: 'pessimistic_write' },
          });
        if (!flight) throw new NotFoundException('Flight not found');
        if (flight.departureTime <= new Date())
          throw new ConflictException('Cannot cancel after departure');
        const result = await manager.getRepository(Booking).delete(id);
        if (!result.affected) throw new NotFoundException('Booking not found');
        await manager
          .getRepository(Flight)
          .update(flight.id, { availableSeats: flight.availableSeats + 1 });
        return true;
      })
      .catch(databaseError);
  }
}
