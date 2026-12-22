import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Baggage } from './baggage.entity.js';
import { BaggageService } from './baggage.service.js';
import { BaggageResolver } from './baggage.resolver.js';
import { AccessModule } from '../common/access.module.js';
@Module({
  imports: [TypeOrmModule.forFeature([Baggage]), AccessModule],
  providers: [BaggageService, BaggageResolver],
})
export class BaggageModule {}
