import { Field, ID, ObjectType } from '@nestjs/graphql';
import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import { User } from '../users/user.entity.js';
import { Flight } from '../flights/flight.entity.js';
import { StaffRole } from '../common/enums.js';

@ObjectType()
@Entity('staff')
export class Staff {
  @Field(() => ID) @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ unique: true, type: 'uuid' }) userId: string;
  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user: Relation<User>;
  @Field() @Column() name: string;
  @Field() @Column({ unique: true }) employeeId: string;
  @Field(() => StaffRole) @Column({ type: 'varchar' }) staffRole: StaffRole;
  @Field(() => ID, { nullable: true })
  @Column({ type: 'uuid', nullable: true })
  assignedFlightId: string | null;
  @ManyToOne(() => Flight, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'assignedFlightId' })
  assignedFlight: Relation<Flight> | null;
}
