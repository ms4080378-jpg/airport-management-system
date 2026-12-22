import {
  Field,
  GraphQLISODateTime,
  ID,
  Int,
  ObjectType,
} from '@nestjs/graphql';
import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';
import { FlightStatus } from '../common/enums.js';

@ObjectType()
@Entity('flights')
export class Flight {
  @Field(() => ID) @PrimaryGeneratedColumn('uuid') id: string;
  @Field() @Column({ unique: true }) flightNumber: string;
  @Field() @Column() departureAirport: string;
  @Field() @Column() destinationAirport: string;
  @Field(() => GraphQLISODateTime)
  @Column({ type: 'timestamptz' })
  departureTime: Date;
  @Field(() => GraphQLISODateTime)
  @Column({ type: 'timestamptz' })
  arrivalTime: Date;
  @Field() @Column() airline: string;
  @Field(() => Int) @Column({ type: 'int' }) totalSeats: number;
  @Field(() => Int) @Column({ type: 'int' }) availableSeats: number;
  @Field(() => FlightStatus)
  @Column({ type: 'varchar', default: FlightStatus.ON_TIME })
  status: FlightStatus;
}

@ObjectType()
export class FlightPage {
  @Field(() => [Flight]) items: Flight[];
  @Field(() => Int) total: number;
  @Field(() => Int) page: number;
  @Field(() => Int) limit: number;
}
