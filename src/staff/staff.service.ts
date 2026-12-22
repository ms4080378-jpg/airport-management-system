import { Injectable, NotFoundException } from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Staff } from './staff.entity.js';
import { User } from '../users/user.entity.js';
import { Flight } from '../flights/flight.entity.js';
import { UserRole } from '../common/enums.js';
import { databaseError } from '../common/database-error.js';
import type {
  CreateStaffInput,
  UpdateStaffInput,
  PaginationInput,
} from '../common/inputs.js';
import { definedFields } from '../common/defined-fields.js';

@Injectable()
export class StaffService {
  constructor(
    @InjectRepository(Staff) private readonly staff: Repository<Staff>,
    private readonly db: DataSource,
    private readonly hasher: PasswordHasher,
  ) {}
  async create(input: CreateStaffInput): Promise<Staff> {
    const passwordHash = await this.hasher.hash(input.password);
    try {
      return await this.db.transaction(async (manager) => {
        const user = await manager
          .getRepository(User)
          .save({ email: input.email, passwordHash, role: UserRole.STAFF });
        return manager
          .getRepository(Staff)
          .save({
            userId: user.id,
            name: input.name,
            employeeId: input.employeeId,
            staffRole: input.staffRole,
            assignedFlightId: null,
          });
      });
    } catch (error) {
      databaseError(error);
    }
  }
  list(user: User, pagination: PaginationInput) {
    return this.staff.find({
      where: user.role === UserRole.ADMIN ? {} : { userId: user.id },
      order: { name: 'ASC', id: 'ASC' },
      skip: (pagination.page - 1) * pagination.limit,
      take: pagination.limit,
    });
  }
  async update(id: string, input: UpdateStaffInput): Promise<Staff> {
    const patch = definedFields(input);
    try {
      if (Object.keys(patch).length) {
        const result = await this.staff.update(id, patch);
        if (!result.affected) throw new NotFoundException('Staff not found');
      }
      const profile = await this.staff.findOneBy({ id });
      if (!profile) throw new NotFoundException('Staff not found');
      return profile;
    } catch (error) {
      databaseError(error);
    }
  }
  async assign(id: string, flightId: string | null): Promise<Staff> {
    try {
      return await this.db.transaction(async (manager) => {
        // Follow the same flight -> staff lock order as status changes.
        if (
          flightId &&
          !(await manager
            .getRepository(Flight)
            .findOne({
              where: { id: flightId },
              lock: { mode: 'pessimistic_read' },
            }))
        )
          throw new NotFoundException('Flight not found');
        const repository = manager.getRepository(Staff);
        const profile = await repository.findOne({
          where: { id },
          lock: { mode: 'pessimistic_write' },
        });
        if (!profile) throw new NotFoundException('Staff not found');
        await repository.update(id, { assignedFlightId: flightId });
        return Object.assign(profile, { assignedFlightId: flightId });
      });
    } catch (error) {
      databaseError(error);
    }
  }
  async remove(id: string): Promise<boolean> {
    return this.db.transaction(async (manager) => {
      const profile = await manager
        .getRepository(Staff)
        .findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!profile) throw new NotFoundException('Staff not found');
      await manager.getRepository(User).delete(profile.userId);
      return true;
    });
  }
}
