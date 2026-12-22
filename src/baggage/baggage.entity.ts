import {
  Field,
  Float,
  GraphQLISODateTime,
  ID,
  ObjectType,
  registerEnumType,
} from '@nestjs/graphql';
import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import { Booking } from '../bookings/booking.entity.js';

export enum BaggageStatus {
  CHECKED_IN = 'CHECKED_IN',
  LOADED = 'LOADED',
  IN_TRANSIT = 'IN_TRANSIT',
  ARRIVED = 'ARRIVED',
  CLAIMED = 'CLAIMED',
}
registerEnumType(BaggageStatus, { name: 'BaggageStatus' });
@ObjectType()
@Entity('baggage')
export class Baggage {
  @Field(() => ID) @PrimaryGeneratedColumn('uuid') id: string;
  @Field(() => ID) @Column({ type: 'uuid' }) bookingId: string;
  @ManyToOne(() => Booking, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'bookingId' })
  booking: Relation<Booking>;
  @Field() @Column({ unique: true }) tagNumber: string;
  @Field(() => Float) @Column({ type: 'double precision' }) weightKg: number;
  @Field(() => BaggageStatus)
  @Column({ type: 'varchar', default: BaggageStatus.CHECKED_IN })
  status: BaggageStatus;
  @Field(() => GraphQLISODateTime)
  @CreateDateColumn({ type: 'timestamptz' })
  checkedInAt: Date;
}
