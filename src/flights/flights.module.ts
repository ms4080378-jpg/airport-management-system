import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Flight } from './flight.entity.js';
import { FlightsService } from './flights.service.js';
import { FlightsResolver } from './flights.resolver.js';
import { FlightEvents } from './flight.events.js';
import { AccessModule } from '../common/access.module.js';
@Module({
  imports: [TypeOrmModule.forFeature([Flight]), AccessModule],
  providers: [FlightsService, FlightsResolver, FlightEvents],
  exports: [FlightsService],
})
export class FlightsModule {}
