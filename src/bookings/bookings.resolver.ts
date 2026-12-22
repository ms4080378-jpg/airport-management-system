import {
  Args,
  Context,
  ID,
  Mutation,
  Parent,
  Query,
  ResolveField,
  Resolver,
} from '@nestjs/graphql';
import { ParseUUIDPipe } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Booking } from './booking.entity.js';
import { BookingsService } from './bookings.service.js';
import { BookFlightInput, PaginationInput } from '../common/inputs.js';
import { Roles } from '../auth/roles.guard.js';
import { UserRole } from '../common/enums.js';
import { User } from '../users/user.entity.js';
import { Flight } from '../flights/flight.entity.js';
import { Passenger } from '../passengers/passenger.entity.js';
import type { Loaders } from '../dataloaders/dataloaders.js';
import { Baggage } from '../baggage/baggage.entity.js';

@Resolver(() => Booking)
export class BookingsResolver {
  constructor(private readonly bookings: BookingsService) {}
  @Roles(UserRole.ADMIN, UserRole.PASSENGER)
  @Mutation(() => Booking)
  bookFlight(@Args('input') input: BookFlightInput, @CurrentUser() user: User) {
    return this.bookings.book(input, user);
  }
  @Query(() => [Booking])
  bookingsList(
    @CurrentUser() user: User,
    @Args('pagination', { nullable: true }) pagination?: PaginationInput,
  ) {
    return this.bookings.list(user, pagination ?? new PaginationInput());
  }
  @Roles(UserRole.ADMIN, UserRole.PASSENGER)
  @Mutation(() => Boolean)
  cancelBooking(
    @Args('id', { type: () => ID }, ParseUUIDPipe) id: string,
    @CurrentUser() user: User,
  ) {
    return this.bookings.cancel(id, user);
  }
  @ResolveField(() => Flight)
  flight(@Parent() booking: Booking, @Context('loaders') loaders: Loaders) {
    return loaders.flight.load(booking.flightId);
  }
  @ResolveField(() => Passenger)
  passenger(@Parent() booking: Booking, @Context('loaders') loaders: Loaders) {
    return loaders.passenger.load(booking.passengerId);
  }
  @ResolveField(() => [Baggage])
  baggage(@Parent() booking: Booking, @Context('loaders') loaders: Loaders) {
    return loaders.bookingBaggage.load(booking.id);
  }
}
