import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Passenger } from './passenger.entity.js';
import { User } from '../users/user.entity.js';
import { Booking } from '../bookings/booking.entity.js';
import { UserRole } from '../common/enums.js';
import { AccessService } from '../common/access.service.js';
import { databaseError } from '../common/database-error.js';
import type {
  RegisterPassengerInput,
  UpdatePassengerInput,
  PaginationInput,
} from '../common/inputs.js';
import { definedFields } from '../common/defined-fields.js';

@Injectable()
export class PassengersService {
  constructor(
    @InjectRepository(Passenger)
    private readonly passengers: Repository<Passenger>,
    private readonly db: DataSource,
    private readonly hasher: PasswordHasher,
    private readonly access: AccessService,
  ) {}
  async register(input: RegisterPassengerInput): Promise<Passenger> {
    const passwordHash = await this.hasher.hash(input.password);
    try {
      return await this.db.transaction(async (manager) => {
        const user = await manager
          .getRepository(User)
          .save({ email: input.email, passwordHash, role: UserRole.PASSENGER });
        return manager
          .getRepository(Passenger)
          .save({
            userId: user.id,
            name: input.name,
            passportNumber: input.passportNumber,
            nationality: input.nationality,
          });
      });
    } catch (error) {
      databaseError(error);
    }
  }
  list(pagination: PaginationInput) {
    return this.passengers.find({
      order: { name: 'ASC', id: 'ASC' },
      skip: (pagination.page - 1) * pagination.limit,
      take: pagination.limit,
    });
  }
  get(user: User, id?: string) {
    return this.access.passenger(user, id);
  }
  async update(id: string, input: UpdatePassengerInput): Promise<Passenger> {
    const patch = definedFields(input);
    try {
      if (!Object.keys(patch).length) {
        const profile = await this.passengers.findOneBy({ id });
        if (!profile) throw new NotFoundException('Passenger not found');
        return profile;
      }
      const result = await this.passengers.update(id, patch);
      if (!result.affected) throw new NotFoundException('Passenger not found');
      return this.passengers.findOneByOrFail({ id });
    } catch (error) {
      databaseError(error);
    }
  }
  async remove(id: string): Promise<boolean> {
    try {
      return await this.db.transaction(async (manager) => {
        const profile = await manager
          .getRepository(Passenger)
          .findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
        if (!profile) throw new NotFoundException('Passenger not found');
        if (await manager.getRepository(Booking).existsBy({ passengerId: id }))
          throw new ConflictException(
            'Cancel passenger bookings before deleting the account',
          );
        await manager.getRepository(User).delete(profile.userId);
        return true;
      });
    } catch (error) {
      databaseError(error);
    }
  }
}
