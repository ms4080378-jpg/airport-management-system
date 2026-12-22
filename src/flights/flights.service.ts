import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Flight, FlightPage } from './flight.entity.js';
import { Booking } from '../bookings/booking.entity.js';
import { FlightStatus, UserRole } from '../common/enums.js';
import { AccessService } from '../common/access.service.js';
import { databaseError } from '../common/database-error.js';
import { FlightEvents } from './flight.events.js';
import type {
  CreateFlightInput,
  UpdateFlightInput,
  FlightFilterInput,
  PaginationInput,
} from '../common/inputs.js';
import type { User } from '../users/user.entity.js';
import { User as UserEntity } from '../users/user.entity.js';
import { Staff } from '../staff/staff.entity.js';
import { definedFields } from '../common/defined-fields.js';
import { recordNotifications } from '../notifications/notifications.module.js';

@Injectable()
export class FlightsService {
  constructor(
    @InjectRepository(Flight) private readonly flights: Repository<Flight>,
    private readonly db: DataSource,
    private readonly access: AccessService,
    private readonly events: FlightEvents,
  ) {}
  getSubscriptionUser(id: string) {
    return this.db.getRepository(UserEntity).findOneBy({ id });
  }
  private validate(
    flight: Pick<
      Flight,
      | 'departureTime'
      | 'arrivalTime'
      | 'departureAirport'
      | 'destinationAirport'
    >,
  ) {
    if (flight.arrivalTime <= flight.departureTime)
      throw new BadRequestException('Arrival must be after departure');
    if (flight.departureAirport === flight.destinationAirport)
      throw new BadRequestException('Departure and destination must differ');
    if (flight.departureTime <= new Date())
      throw new BadRequestException('Departure must be in the future');
  }
  async create(input: CreateFlightInput): Promise<Flight> {
    this.validate(input);
    try {
      return await this.flights.save(
        this.flights.create(
          Object.assign({}, input, { availableSeats: input.totalSeats }),
        ),
      );
    } catch (error) {
      databaseError(error);
    }
  }
  async get(id: string, user: User): Promise<Flight> {
    await this.access.flight(user, id);
    const flight = await this.flights.findOneBy({ id });
    if (!flight) throw new NotFoundException('Flight not found');
    return flight;
  }
  async list(
    user: User,
    pagination: PaginationInput,
    filter: FlightFilterInput = {},
  ): Promise<FlightPage> {
    const query = this.flights.createQueryBuilder('flight');
    if (user.role === UserRole.STAFF) {
      const id = await this.access.assignedFlight(user);
      if (!id)
        return {
          items: [],
          total: 0,
          page: pagination.page,
          limit: pagination.limit,
        };
      query.andWhere('flight.id = :assignedId', { assignedId: id });
    }
    if (user.role === UserRole.PASSENGER)
      query.andWhere(
        'flight.status != :canceled AND flight.departureTime > :now',
        { canceled: FlightStatus.CANCELED, now: new Date() },
      );
    if (filter.destinationAirport)
      query.andWhere('flight.destinationAirport = :destination', {
        destination: filter.destinationAirport,
      });
    if (filter.airline)
      query.andWhere('LOWER(flight.airline) = LOWER(:airline)', {
        airline: filter.airline,
      });
    if (filter.status)
      query.andWhere('flight.status = :status', { status: filter.status });
    if (
      filter.departureFrom &&
      filter.departureTo &&
      filter.departureFrom > filter.departureTo
    )
      throw new BadRequestException('Invalid departure range');
    if (filter.departureFrom)
      query.andWhere('flight.departureTime >= :from', {
        from: filter.departureFrom,
      });
    if (filter.departureTo)
      query.andWhere('flight.departureTime <= :to', { to: filter.departureTo });
    if (filter.departureDate) {
      const start = new Date(`${filter.departureDate}T00:00:00.000Z`);
      if (
        Number.isNaN(start.getTime()) ||
        start.toISOString().slice(0, 10) !== filter.departureDate
      )
        throw new BadRequestException('Invalid departure date');
      query.andWhere(
        'flight.departureTime >= :start AND flight.departureTime < :end',
        { start, end: new Date(start.getTime() + 86400000) },
      );
    }
    const [items, total] = await query
      .orderBy('flight.departureTime', 'ASC')
      .addOrderBy('flight.id', 'ASC')
      .skip((pagination.page - 1) * pagination.limit)
      .take(pagination.limit)
      .getManyAndCount();
    return { items, total, page: pagination.page, limit: pagination.limit };
  }
  async update(id: string, input: UpdateFlightInput): Promise<Flight> {
    try {
      return await this.db.transaction(async (manager) => {
        const repository = manager.getRepository(Flight);
        const flight = await repository.findOne({
          where: { id },
          lock: { mode: 'pessimistic_write' },
        });
        if (!flight) throw new NotFoundException('Flight not found');
        const patch = definedFields(input);
        const next = Object.assign(new Flight(), flight, patch);
        this.validate(next);
        const booked = flight.totalSeats - flight.availableSeats;
        const highestSeat = await manager
          .getRepository(Booking)
          .maximum('seatNumber', { flightId: id });
        if (
          next.totalSeats < booked ||
          (highestSeat && next.totalSeats < highestSeat)
        )
          throw new ConflictException(
            'Capacity cannot exclude an existing booking or seat',
          );
        await repository.update(id, {
          ...patch,
          availableSeats: next.totalSeats - booked,
        });
        return Object.assign(next, {
          availableSeats: next.totalSeats - booked,
        });
      });
    } catch (error) {
      databaseError(error);
    }
  }
  async remove(id: string): Promise<boolean> {
    try {
      const result = await this.flights.delete(id);
      if (!result.affected) throw new NotFoundException('Flight not found');
      return true;
    } catch (error) {
      databaseError(error);
    }
  }
  async setStatus(
    id: string,
    status: FlightStatus,
    user: User,
  ): Promise<Flight> {
    const flight = await this.db.transaction(async (manager) => {
      const repository = manager.getRepository(Flight);
      const flight = await repository.findOne({
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!flight) throw new NotFoundException('Flight not found');
      if (user.role === UserRole.STAFF) {
        const staff = await manager.getRepository(Staff).findOne({
          where: { userId: user.id },
          lock: { mode: 'pessimistic_read' },
        });
        if (staff?.assignedFlightId !== id) {
          throw new ForbiddenException(
            'Staff may only manage their assigned flight',
          );
        }
      }
      await repository.update(id, { status });
      if (flight.status !== status) {
        const passengers = await manager
          .getRepository(Booking)
          .createQueryBuilder('booking')
          .innerJoin('booking.passenger', 'passenger')
          .select('passenger.userId', 'userId')
          .where('booking.flightId = :id', { id })
          .getRawMany<{ userId: string }>();
        await recordNotifications(
          manager,
          passengers.map((passenger) => passenger.userId),
          'FLIGHT_STATUS_CHANGED',
          `Flight ${flight.flightNumber} is now ${status}.`,
        );
      }
      return Object.assign(flight, { status });
    });
    await this.events.publish(flight);
    return flight;
  }
}
