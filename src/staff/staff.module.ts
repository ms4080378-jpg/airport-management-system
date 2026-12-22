import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Staff } from './staff.entity.js';
import { StaffService } from './staff.service.js';
import { StaffResolver } from './staff.resolver.js';
@Module({
  imports: [TypeOrmModule.forFeature([Staff])],
  providers: [StaffService, StaffResolver],
})
export class StaffModule {}
