import { Field, ID, ObjectType } from '@nestjs/graphql';
import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';
import { UserRole } from '../common/enums.js';

@ObjectType()
@Entity('users')
export class User {
  @Field(() => ID) @PrimaryGeneratedColumn('uuid') id: string;
  @Field() @Column({ unique: true }) email: string;
  @Column({ select: false }) passwordHash: string;
  @Field(() => UserRole)
  @Column({ type: 'varchar', default: UserRole.PASSENGER })
  role: UserRole;
}
