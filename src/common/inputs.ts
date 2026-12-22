import { Field, GraphQLISODateTime, ID, InputType, Int } from '@nestjs/graphql';
import {
  IsEmail,
  IsEnum,
  IsInt,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  Min,
  ValidateIf,
  IsDate,
  MaxLength,
  IsByteLength,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { FlightStatus, StaffRole } from './enums.js';

const Trim = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  );
const Email = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  );
const Upper = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  );
// Omitted fields may be patched; explicit null is rejected by validation.
const Optional = () => ValidateIf((_object, value) => value !== undefined);

@InputType()
export class LoginInput {
  @Field() @Email() @IsEmail() @MaxLength(254) email: string;
  @Field() @IsString() @Length(1, 128) password: string;
}
@InputType()
export class RegisterPassengerInput {
  @Field() @Email() @IsEmail() @MaxLength(254) email: string;
  @Field() @IsString() @Length(12, 128) @IsByteLength(12, 72) password: string;
  @Field() @Trim() @IsString() @Length(2, 120) name: string;
  @Field() @Upper() @Matches(/^[A-Z0-9]{5,20}$/) passportNumber: string;
  @Field() @Trim() @IsString() @Length(2, 80) nationality: string;
}
@InputType()
export class UpdatePassengerInput {
  @Field({ nullable: true })
  @Optional()
  @Trim()
  @IsString()
  @Length(2, 120)
  name?: string;
  @Field({ nullable: true })
  @Optional()
  @Upper()
  @Matches(/^[A-Z0-9]{5,20}$/)
  passportNumber?: string;
  @Field({ nullable: true })
  @Optional()
  @Trim()
  @IsString()
  @Length(2, 80)
  nationality?: string;
}
@InputType()
export class CreateFlightInput {
  @Field() @Upper() @Matches(/^[A-Z0-9-]{2,12}$/) flightNumber: string;
  @Field() @Upper() @Matches(/^[A-Z]{3}$/) departureAirport: string;
  @Field() @Upper() @Matches(/^[A-Z]{3}$/) destinationAirport: string;
  @Field(() => GraphQLISODateTime) @IsDate() departureTime: Date;
  @Field(() => GraphQLISODateTime) @IsDate() arrivalTime: Date;
  @Field() @Trim() @IsString() @Length(2, 100) airline: string;
  @Field(() => Int) @IsInt() @Min(1) @Max(1000) totalSeats: number;
}
@InputType()
export class UpdateFlightInput {
  @Field({ nullable: true })
  @Optional()
  @Upper()
  @Matches(/^[A-Z0-9-]{2,12}$/)
  flightNumber?: string;
  @Field({ nullable: true })
  @Optional()
  @Upper()
  @Matches(/^[A-Z]{3}$/)
  departureAirport?: string;
  @Field({ nullable: true })
  @Optional()
  @Upper()
  @Matches(/^[A-Z]{3}$/)
  destinationAirport?: string;
  @Field(() => GraphQLISODateTime, { nullable: true })
  @Optional()
  @IsDate()
  departureTime?: Date;
  @Field(() => GraphQLISODateTime, { nullable: true })
  @Optional()
  @IsDate()
  arrivalTime?: Date;
  @Field({ nullable: true })
  @Optional()
  @Trim()
  @IsString()
  @Length(2, 100)
  airline?: string;
  @Field(() => Int, { nullable: true })
  @Optional()
  @IsInt()
  @Min(1)
  @Max(1000)
  totalSeats?: number;
}
@InputType()
export class FlightFilterInput {
  @Field({ nullable: true })
  @Optional()
  @Upper()
  @Matches(/^[A-Z]{3}$/)
  destinationAirport?: string;
  @Field({ nullable: true })
  @Optional()
  @Trim()
  @IsString()
  @Length(2, 100)
  airline?: string;
  @Field({ nullable: true, description: 'UTC date in YYYY-MM-DD format' })
  @Optional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  departureDate?: string;
  @Field(() => GraphQLISODateTime, { nullable: true })
  @Optional()
  @IsDate()
  departureFrom?: Date;
  @Field(() => GraphQLISODateTime, { nullable: true })
  @Optional()
  @IsDate()
  departureTo?: Date;
  @Field(() => FlightStatus, { nullable: true })
  @Optional()
  @IsEnum(FlightStatus)
  status?: FlightStatus;
}
@InputType()
export class PaginationInput {
  @Field(() => Int, { defaultValue: 1 }) @IsInt() @Min(1) @Max(100000) page = 1;
  @Field(() => Int, { defaultValue: 20 }) @IsInt() @Min(1) @Max(100) limit = 20;
}
@InputType()
export class CreateStaffInput {
  @Field() @Email() @IsEmail() @MaxLength(254) email: string;
  @Field() @IsString() @Length(12, 128) @IsByteLength(12, 72) password: string;
  @Field() @Trim() @IsString() @Length(2, 120) name: string;
  @Field() @Upper() @Matches(/^[A-Z0-9-]{2,30}$/) employeeId: string;
  @Field(() => StaffRole) @IsEnum(StaffRole) staffRole: StaffRole;
}
@InputType()
export class UpdateStaffInput {
  @Field({ nullable: true })
  @Optional()
  @Trim()
  @IsString()
  @Length(2, 120)
  name?: string;
  @Field({ nullable: true })
  @Optional()
  @Upper()
  @Matches(/^[A-Z0-9-]{2,30}$/)
  employeeId?: string;
  @Field(() => StaffRole, { nullable: true })
  @Optional()
  @IsEnum(StaffRole)
  staffRole?: StaffRole;
}
@InputType()
export class BookFlightInput {
  @Field(() => ID) @IsUUID() flightId: string;
  @Field(() => ID, { nullable: true })
  @Optional()
  @IsUUID()
  passengerId?: string;
  @Field(() => Int, { nullable: true })
  @Optional()
  @IsInt()
  @Min(1)
  @Max(1000)
  seatNumber?: number;
}
