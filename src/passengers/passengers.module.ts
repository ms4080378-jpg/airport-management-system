import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Passenger } from './passenger.entity.js';
import { PassengersResolver } from './passengers.resolver.js';
import { PassengersService } from './passengers.service.js';
import { AccessModule } from '../common/access.module.js';
@Module({
  imports: [TypeOrmModule.forFeature([Passenger]), AccessModule],
  providers: [PassengersResolver, PassengersService],
})
export class PassengersModule {}
