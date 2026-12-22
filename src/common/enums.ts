import { registerEnumType } from '@nestjs/graphql';

export enum UserRole {
  ADMIN = 'ADMIN',
  STAFF = 'STAFF',
  PASSENGER = 'PASSENGER',
}
export enum StaffRole {
  PILOT = 'PILOT',
  CABIN_CREW = 'CABIN_CREW',
  GROUND_STAFF = 'GROUND_STAFF',
  SECURITY = 'SECURITY',
}
export enum FlightStatus {
  ON_TIME = 'ON_TIME',
  DELAYED = 'DELAYED',
  CANCELED = 'CANCELED',
}
registerEnumType(UserRole, { name: 'UserRole' });
registerEnumType(StaffRole, { name: 'StaffRole' });
registerEnumType(FlightStatus, { name: 'FlightStatus' });
