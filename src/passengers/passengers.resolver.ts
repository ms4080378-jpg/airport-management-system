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
import { CurrentUser, Public } from '@nestjs/authentication';
import { Passenger } from './passenger.entity.js';
import { PassengersService } from './passengers.service.js';
import {
  RegisterPassengerInput,
  UpdatePassengerInput,
  PaginationInput,
} from '../common/inputs.js';
import { User } from '../users/user.entity.js';
import { UserRole } from '../common/enums.js';
import { Roles } from '../auth/roles.guard.js';
import { Booking } from '../bookings/booking.entity.js';
import type { Loaders } from '../dataloaders/dataloaders.js';
import { Throttle } from '@nestjs/throttler';

@Resolver(() => Passenger)
export class PassengersResolver {
  constructor(private readonly passengers: PassengersService) {}
  @Public()
  @Mutation(() => Passenger)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  registerPassenger(@Args('input') input: RegisterPassengerInput) {
    return this.passengers.register(input);
  }
  @Roles(UserRole.ADMIN)
  @Query(() => [Passenger])
  passengersList(
    @Args('pagination', { nullable: true }) pagination?: PaginationInput,
  ) {
    return this.passengers.list(pagination ?? new PaginationInput());
  }
  @Roles(UserRole.ADMIN, UserRole.PASSENGER)
  @Query(() => Passenger)
  passenger(
    @CurrentUser() user: User,
    @Args(
      'id',
      { type: () => ID, nullable: true },
      new ParseUUIDPipe({ optional: true }),
    )
    id?: string,
  ) {
    return this.passengers.get(user, id);
  }
  @Roles(UserRole.ADMIN)
  @Mutation(() => Passenger)
  updatePassenger(
    @Args('id', { type: () => ID }, ParseUUIDPipe) id: string,
    @Args('input') input: UpdatePassengerInput,
  ) {
    return this.passengers.update(id, input);
  }
  @Roles(UserRole.ADMIN)
  @Mutation(() => Boolean)
  deletePassenger(@Args('id', { type: () => ID }, ParseUUIDPipe) id: string) {
    return this.passengers.remove(id);
  }
  @Roles(UserRole.ADMIN, UserRole.PASSENGER)
  @ResolveField(() => [Booking])
  async bookings(
    @Parent() profile: Passenger,
    @CurrentUser() user: User,
    @Context('loaders') loaders: Loaders,
  ) {
    if (user.role !== UserRole.ADMIN)
      await this.passengers.get(user, profile.id);
    return loaders.passengerBookings.load(profile.id);
  }
}
