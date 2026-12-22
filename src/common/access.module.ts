import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AccessService } from './access.service.js';
import { Staff } from '../staff/staff.entity.js';
import { Passenger } from '../passengers/passenger.entity.js';
@Module({
  imports: [TypeOrmModule.forFeature([Staff, Passenger])],
  providers: [AccessService],
  exports: [AccessService],
})
export class AccessModule {}
