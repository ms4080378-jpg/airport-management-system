import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository, type EntityManager } from 'typeorm';
import { randomUUID } from 'node:crypto';
import { Baggage, BaggageStatus } from './baggage.entity.js';
import { Booking } from '../bookings/booking.entity.js';
import { Flight } from '../flights/flight.entity.js';
import { Staff } from '../staff/staff.entity.js';
import { UserRole, FlightStatus } from '../common/enums.js';
import { AccessService } from '../common/access.service.js';
import { databaseError } from '../common/database-error.js';
import type { User } from '../users/user.entity.js';

@Injectable()
export class BaggageService {
  constructor(
    @InjectRepository(Baggage) private readonly baggage: Repository<Baggage>,
    private readonly db: DataSource,
    private readonly access: AccessService,
  ) {}
  private async authorize(bookingId: string, user: User) {
    const booking = await this.db
      .getRepository(Booking)
      .findOneBy({ id: bookingId });
    if (!booking) throw new NotFoundException('Booking not found');
    if (user.role === UserRole.PASSENGER)
      await this.access.passenger(user, booking.passengerId);
    else await this.access.flight(user, booking.flightId);
    return booking;
  }
  private async lockAssignment(
    manager: EntityManager,
    booking: Booking,
    user: User,
  ) {
    if (![UserRole.ADMIN, UserRole.STAFF].includes(user.role))
      throw new ForbiddenException('Only staff can manage baggage');
    const flight = await manager
      .getRepository(Flight)
      .findOne({
        where: { id: booking.flightId },
        lock: { mode: 'pessimistic_write' },
      });
    if (!flight) throw new NotFoundException('Flight not found');
    if (user.role === UserRole.STAFF) {
      const staff = await manager
        .getRepository(Staff)
        .findOne({
          where: { userId: user.id },
          lock: { mode: 'pessimistic_read' },
        });
      if (staff?.assignedFlightId !== flight.id)
        throw new ForbiddenException(
          'Staff may only manage baggage on their assigned flight',
        );
    }
    if (
      !(await manager
        .getRepository(Booking)
        .findOne({
          where: { id: booking.id },
          lock: { mode: 'pessimistic_read' },
        }))
    )
      throw new NotFoundException('Booking not found');
    return flight;
  }
  async list(bookingId: string, user: User): Promise<Baggage[]> {
    await this.authorize(bookingId, user);
    return this.baggage.find({
      where: { bookingId },
      order: { checkedInAt: 'ASC' },
    });
  }
  async checkIn(
    bookingId: string,
    weightKg: number,
    user: User,
  ): Promise<Baggage> {
    if (user.role === UserRole.PASSENGER)
      throw new ForbiddenException('Only staff can check in baggage');
    const booking = await this.authorize(bookingId, user);
    try {
      return await this.db.transaction(async (manager) => {
        const flight = await this.lockAssignment(manager, booking, user);
        if (
          !flight ||
          flight.status === FlightStatus.CANCELED ||
          flight.departureTime <= new Date()
        )
          throw new ConflictException(
            'Baggage check-in is closed for this flight',
          );
        const bag = manager.getRepository(Baggage).create({
          bookingId,
          weightKg,
          tagNumber: `BAG-${randomUUID()}`,
          status: BaggageStatus.CHECKED_IN,
        });
        return manager.getRepository(Baggage).save(bag);
      });
    } catch (error) {
      databaseError(error);
    }
  }
  async setStatus(
    id: string,
    status: BaggageStatus,
    user: User,
  ): Promise<Baggage> {
    const bag = await this.baggage.findOneBy({ id });
    if (!bag) throw new NotFoundException('Baggage not found');
    const booking = await this.authorize(bag.bookingId, user);
    return this.db
      .transaction(async (manager) => {
        await this.lockAssignment(manager, booking, user);
        const result = await manager
          .getRepository(Baggage)
          .update(id, { status });
        if (!result.affected) throw new NotFoundException('Baggage not found');
        return Object.assign(bag, { status });
      })
      .catch(databaseError);
  }
  async remove(id: string, user: User): Promise<boolean> {
    const bag = await this.baggage.findOneBy({ id });
    if (!bag) throw new NotFoundException('Baggage not found');
    const booking = await this.authorize(bag.bookingId, user);
    return this.db
      .transaction(async (manager) => {
        await this.lockAssignment(manager, booking, user);
        const result = await manager.getRepository(Baggage).delete(id);
        if (!result.affected) throw new NotFoundException('Baggage not found');
        return true;
      })
      .catch(databaseError);
  }
}
