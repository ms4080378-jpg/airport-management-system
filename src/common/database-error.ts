import { ConflictException } from '@nestjs/common';
import { QueryFailedError } from 'typeorm';

export function databaseError(error: unknown): never {
  if (error instanceof QueryFailedError) {
    const code = (error.driverError as { code?: string }).code;
    if (code === '23505')
      throw new ConflictException(
        'A record with these unique details already exists',
      );
    if (code === '23503')
      throw new ConflictException('This record is linked to another record');
    if (code === '23514')
      throw new ConflictException('The operation violates a data constraint');
  }
  throw error;
}
