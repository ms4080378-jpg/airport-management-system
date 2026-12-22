import {
  Field,
  GraphQLISODateTime,
  ID,
  Int,
  ObjectType,
} from '@nestjs/graphql';
import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
  type Relation,
} from 'typeorm';
import { Flight } from '../flights/flight.entity.js';
import { Passenger } from '../passengers/passenger.entity.js';

@ObjectType()
@Entity('bookings')
@Unique(['flightId', 'seatNumber'])
@Unique(['flightId', 'passengerId'])
export class Booking {
  @Field(() => ID) @PrimaryGeneratedColumn('uuid') id: string;
  @Field(() => ID) @Column({ type: 'uuid' }) flightId: string;
  @ManyToOne(() => Flight, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'flightId' })
  flight: Relation<Flight>;
  @Field(() => ID) @Column({ type: 'uuid' }) passengerId: string;
  @ManyToOne(() => Passenger, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'passengerId' })
  passenger: Relation<Passenger>;
  @Field(() => Int) @Column({ type: 'int' }) seatNumber: number;
  @Field(() => GraphQLISODateTime)
  @CreateDateColumn({ type: 'timestamptz' })
  bookedAt: Date;
}
