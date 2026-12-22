import {
  Args,
  Context,
  ID,
  Mutation,
  Parent,
  Query,
  ResolveField,
  Resolver,
  Subscription,
} from '@nestjs/graphql';
import {
  ParseUUIDPipe as UUIDPipe,
  ForbiddenException,
  UnauthorizedException,
  HttpException,
} from '@nestjs/common';
import { GraphQLError } from 'graphql';
import {
  CurrentUser,
  CurrentSession,
  type JwtClaims,
} from '@nestjs/authentication';
import { FlightsService } from './flights.service.js';
import { Flight, FlightPage } from './flight.entity.js';
import { FlightEvents, FlightStatusEvent } from './flight.events.js';
import { Roles } from '../auth/roles.guard.js';
import { FlightStatus, UserRole } from '../common/enums.js';
import {
  CreateFlightInput,
  UpdateFlightInput,
  PaginationInput,
  FlightFilterInput,
} from '../common/inputs.js';
import { User } from '../users/user.entity.js';
import { Booking } from '../bookings/booking.entity.js';
import { Staff } from '../staff/staff.entity.js';
import type { Loaders } from '../dataloaders/dataloaders.js';

@Resolver(() => Flight)
export class FlightsResolver {
  constructor(
    private readonly flights: FlightsService,
    private readonly events: FlightEvents,
  ) {}
  @Query(() => FlightPage)
  flightsList(
    @CurrentUser() user: User,
    @Args('pagination', { nullable: true }) pagination?: PaginationInput,
    @Args('filter', { nullable: true }) filter?: FlightFilterInput,
  ) {
    return this.flights.list(
      user,
      pagination ?? new PaginationInput(),
      filter ?? {},
    );
  }
  @Query(() => Flight)
  flight(
    @Args('id', { type: () => ID }, UUIDPipe) id: string,
    @CurrentUser() user: User,
  ) {
    return this.flights.get(id, user);
  }
  @Roles(UserRole.ADMIN)
  @Mutation(() => Flight)
  createFlight(@Args('input') input: CreateFlightInput) {
    return this.flights.create(input);
  }
  @Roles(UserRole.ADMIN)
  @Mutation(() => Flight)
  updateFlight(
    @Args('id', { type: () => ID }, UUIDPipe) id: string,
    @Args('input') input: UpdateFlightInput,
  ) {
    return this.flights.update(id, input);
  }
  @Roles(UserRole.ADMIN)
  @Mutation(() => Boolean)
  deleteFlight(@Args('id', { type: () => ID }, UUIDPipe) id: string) {
    return this.flights.remove(id);
  }
  @Roles(UserRole.ADMIN, UserRole.STAFF)
  @Mutation(() => Flight)
  updateFlightStatus(
    @Args('id', { type: () => ID }, UUIDPipe) id: string,
    @Args('status', { type: () => FlightStatus }) status: FlightStatus,
    @CurrentUser() user: User,
  ) {
    return this.flights.setStatus(id, status, user);
  }
  @Roles(UserRole.ADMIN, UserRole.STAFF)
  @ResolveField(() => [Booking])
  async bookings(
    @Parent() flight: Flight,
    @CurrentUser() user: User,
    @Context('loaders') loaders: Loaders,
  ) {
    if (
      user.role === UserRole.STAFF &&
      (await loaders.staffByUser.load(user.id))[0]?.assignedFlightId !==
        flight.id
    )
      throw new ForbiddenException(
        'Staff may only access their assigned flight',
      );
    return loaders.flightBookings.load(flight.id);
  }
  @Roles(UserRole.ADMIN, UserRole.STAFF)
  @ResolveField(() => [Staff])
  async staff(
    @Parent() flight: Flight,
    @CurrentUser() user: User,
    @Context('loaders') loaders: Loaders,
  ) {
    if (
      user.role === UserRole.STAFF &&
      (await loaders.staffByUser.load(user.id))[0]?.assignedFlightId !==
        flight.id
    )
      throw new ForbiddenException(
        'Staff may only access their assigned flight',
      );
    return loaders.flightStaff.load(flight.id);
  }
  @Subscription(() => FlightStatusEvent)
  async flightStatusUpdated(
    @Args('flightId', { type: () => ID }, UUIDPipe) id: string,
    @CurrentUser() user: User,
    @CurrentSession() session: JwtClaims,
  ) {
    await this.flights.get(id, user);
    const iterator = this.events.subscribe(id);
    const exp = session.exp ?? 0;
    const timeout = setTimeout(
      () => {
        void iterator.return();
      },
      Math.max(0, exp * 1000 - Date.now()),
    );
    const service = this.flights;
    return {
      [Symbol.asyncIterator]() {
        return this;
      },
      async next() {
        try {
          const result = await iterator.next();
          if (result.done) clearTimeout(timeout);
          if (!result.done) {
            if (Date.now() >= exp * 1000)
              throw new UnauthorizedException('Token expired; reconnect');
            // Reload the account and assignment on delivery, not only on subscription.
            const fresh = await service.getSubscriptionUser(user.id);
            if (!fresh)
              throw new UnauthorizedException('Account is no longer active');
            await service.get(id, fresh);
          }
          return result;
        } catch (error) {
          clearTimeout(timeout);
          await iterator.return();
          if (error instanceof HttpException) {
            const codes: Record<number, string> = {
              401: 'UNAUTHENTICATED',
              403: 'FORBIDDEN',
              404: 'NOT_FOUND',
            };
            throw new GraphQLError(error.message, {
              extensions: {
                code: codes[error.getStatus()] ?? 'INTERNAL_SERVER_ERROR',
              },
            });
          }
          throw error;
        }
      },
      async return() {
        clearTimeout(timeout);
        return iterator.return();
      },
      async throw(error: unknown) {
        clearTimeout(timeout);
        await iterator.return();
        throw error;
      },
    };
  }
}
