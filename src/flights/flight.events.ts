import { Injectable } from '@nestjs/common';
import { Field, GraphQLISODateTime, ID, ObjectType } from '@nestjs/graphql';
import { PubSub } from 'graphql-subscriptions';
import { FlightStatus } from '../common/enums.js';
import type { Flight } from './flight.entity.js';

@ObjectType()
export class FlightStatusEvent {
  @Field(() => ID) flightId: string;
  @Field(() => FlightStatus) status: FlightStatus;
  @Field(() => GraphQLISODateTime) updatedAt: Date;
}
@Injectable()
export class FlightEvents {
  private readonly pubsub = new PubSub();
  publish(flight: Flight) {
    return this.pubsub.publish(`flight:${flight.id}`, {
      flightStatusUpdated: {
        flightId: flight.id,
        status: flight.status,
        updatedAt: new Date(),
      },
    });
  }
  subscribe(id: string) {
    return this.pubsub.asyncIterableIterator<{
      flightStatusUpdated: FlightStatusEvent;
    }>(`flight:${id}`);
  }
}
