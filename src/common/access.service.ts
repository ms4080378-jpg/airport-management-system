import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { UserRole } from './enums.js';
import { Staff } from '../staff/staff.entity.js';
import { Passenger } from '../passengers/passenger.entity.js';
import type { User } from '../users/user.entity.js';

@Injectable()
export class AccessService {
  constructor(
    @InjectRepository(Staff) private readonly staff: Repository<Staff>,
    @InjectRepository(Passenger)
    private readonly passengers: Repository<Passenger>,
  ) {}
  async assignedFlight(user: User): Promise<string | null> {
    return (
      (await this.staff.findOneBy({ userId: user.id }))?.assignedFlightId ??
      null
    );
  }
  async flight(user: User, flightId: string): Promise<void> {
    if (
      user.role !== UserRole.STAFF ||
      (await this.assignedFlight(user)) === flightId
    )
      return;
    throw new ForbiddenException('Staff may only access their assigned flight');
  }
  async passenger(user: User, passengerId?: string): Promise<Passenger> {
    const profile = await this.passengers.findOneBy(
      user.role === UserRole.ADMIN && passengerId
        ? { id: passengerId }
        : { userId: user.id },
    );
    if (!profile) throw new NotFoundException('Passenger not found');
    if (passengerId && profile.id !== passengerId)
      throw new ForbiddenException(
        'You may only access your own passenger profile',
      );
    return profile;
  }
}
