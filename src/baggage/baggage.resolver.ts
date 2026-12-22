import {
  Args,
  Field,
  Float,
  ID,
  InputType,
  Mutation,
  Query,
  Resolver,
} from '@nestjs/graphql';
import { ParseUUIDPipe } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { IsNumber, IsUUID, Max, Min } from 'class-validator';
import { Baggage, BaggageStatus } from './baggage.entity.js';
import { BaggageService } from './baggage.service.js';
import { User } from '../users/user.entity.js';
import { UserRole } from '../common/enums.js';
import { Roles } from '../auth/roles.guard.js';

@InputType()
export class CheckInBaggageInput {
  @Field(() => ID) @IsUUID() bookingId: string;
  @Field(() => Float)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(0.1)
  @Max(32)
  weightKg: number;
}
@Resolver(() => Baggage)
export class BaggageResolver {
  constructor(private readonly baggage: BaggageService) {}
  @Query(() => [Baggage])
  baggageList(
    @Args('bookingId', { type: () => ID }, ParseUUIDPipe) bookingId: string,
    @CurrentUser() user: User,
  ) {
    return this.baggage.list(bookingId, user);
  }
  @Roles(UserRole.ADMIN, UserRole.STAFF)
  @Mutation(() => Baggage)
  checkInBaggage(
    @Args('input') input: CheckInBaggageInput,
    @CurrentUser() user: User,
  ) {
    return this.baggage.checkIn(input.bookingId, input.weightKg, user);
  }
  @Roles(UserRole.ADMIN, UserRole.STAFF)
  @Mutation(() => Baggage)
  updateBaggageStatus(
    @Args('id', { type: () => ID }, ParseUUIDPipe) id: string,
    @Args('status', { type: () => BaggageStatus }) status: BaggageStatus,
    @CurrentUser() user: User,
  ) {
    return this.baggage.setStatus(id, status, user);
  }
  @Roles(UserRole.ADMIN, UserRole.STAFF)
  @Mutation(() => Boolean)
  deleteBaggage(
    @Args('id', { type: () => ID }, ParseUUIDPipe) id: string,
    @CurrentUser() user: User,
  ) {
    return this.baggage.remove(id, user);
  }
}
