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
import { ForbiddenException, ParseUUIDPipe } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Staff } from './staff.entity.js';
import { StaffService } from './staff.service.js';
import { User } from '../users/user.entity.js';
import { Flight } from '../flights/flight.entity.js';
import { UserRole } from '../common/enums.js';
import { Roles } from '../auth/roles.guard.js';
import {
  CreateStaffInput,
  UpdateStaffInput,
  PaginationInput,
} from '../common/inputs.js';
import type { Loaders } from '../dataloaders/dataloaders.js';

@Roles(UserRole.ADMIN, UserRole.STAFF)
@Resolver(() => Staff)
export class StaffResolver {
  constructor(private readonly staff: StaffService) {}
  @Query(() => [Staff])
  staffList(
    @CurrentUser() user: User,
    @Args('pagination', { nullable: true }) pagination?: PaginationInput,
  ) {
    return this.staff.list(user, pagination ?? new PaginationInput());
  }
  @Roles(UserRole.ADMIN)
  @Mutation(() => Staff)
  createStaff(@Args('input') input: CreateStaffInput) {
    return this.staff.create(input);
  }
  @Roles(UserRole.ADMIN)
  @Mutation(() => Staff)
  updateStaff(
    @Args('id', { type: () => ID }, ParseUUIDPipe) id: string,
    @Args('input') input: UpdateStaffInput,
  ) {
    return this.staff.update(id, input);
  }
  @Roles(UserRole.ADMIN)
  @Mutation(() => Staff)
  assignStaff(
    @Args('id', { type: () => ID }, ParseUUIDPipe) id: string,
    @Args(
      'flightId',
      { type: () => ID, nullable: true },
      new ParseUUIDPipe({ optional: true }),
    )
    flightId?: string,
  ) {
    return this.staff.assign(id, flightId ?? null);
  }
  @Roles(UserRole.ADMIN)
  @Mutation(() => Boolean)
  deleteStaff(@Args('id', { type: () => ID }, ParseUUIDPipe) id: string) {
    return this.staff.remove(id);
  }
  @ResolveField(() => Flight, { nullable: true })
  assignedFlight(
    @Parent() staff: Staff,
    @CurrentUser() user: User,
    @Context('loaders') loaders: Loaders,
  ) {
    if (user.role === UserRole.STAFF && staff.userId !== user.id)
      throw new ForbiddenException('You may only access your own assignment');
    return staff.assignedFlightId
      ? loaders.flight.load(staff.assignedFlightId)
      : null;
  }
}
