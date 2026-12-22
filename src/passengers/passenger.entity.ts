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

@ObjectType()
@Entity('passengers')
export class Passenger {
  @Field(() => ID) @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ unique: true, type: 'uuid' }) userId: string;
  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user: Relation<User>;
  @Field() @Column() name: string;
  @Field() @Column({ unique: true }) passportNumber: string;
  @Field() @Column() nationality: string;
}
