import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Booking } from './booking.entity.js';
import { BookingsService } from './bookings.service.js';
import { BookingsResolver } from './bookings.resolver.js';
import { AccessModule } from '../common/access.module.js';
@Module({
  imports: [TypeOrmModule.forFeature([Booking]), AccessModule],
  providers: [BookingsService, BookingsResolver],
})
export class BookingsModule {}
