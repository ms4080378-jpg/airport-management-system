import { DataSource, In } from 'typeorm';
import { BcryptPasswordHasher } from '../auth/bcrypt-password.hasher.js';
import { User } from '../users/user.entity.js';
import { Passenger } from '../passengers/passenger.entity.js';
import { Staff } from '../staff/staff.entity.js';
import { Flight } from '../flights/flight.entity.js';
import { Booking } from '../bookings/booking.entity.js';
import { Baggage, BaggageStatus } from '../baggage/baggage.entity.js';
import { Notification } from '../notifications/notification.entity.js';
import { UserRole, StaffRole, FlightStatus } from '../common/enums.js';

export const seedId = (value: number) =>
  `a1700000-0000-4000-8000-${String(value).padStart(12, '0')}`;

export async function seedDevelopment(
  db: DataSource,
  password: string,
  hasher = new BcryptPasswordHasher(),
) {
  if (
    process.env.NODE_ENV !== 'development' ||
    !['airport_management', 'airport_management_test'].includes(
      String(db.options.database),
    )
  )
    throw new Error('Seed is restricted to development airport databases');
  if (!password || password.length < 12 || Buffer.byteLength(password) > 72)
    throw new Error(
      'SEED_PASSWORD must contain 12+ characters and at most 72 UTF-8 bytes',
    );
  return db.transaction(async (manager) => {
    await manager.query('SELECT pg_advisory_xact_lock(1790000000)');
    const fixtures = [
      { entity: User, start: 1, count: 9 },
      { entity: Flight, start: 100, count: 5 },
      { entity: Passenger, start: 200, count: 5 },
      { entity: Staff, start: 300, count: 3 },
      { entity: Booking, start: 400, count: 5 },
      { entity: Baggage, start: 500, count: 3 },
      { entity: Notification, start: 600, count: 6 },
    ];
    const counts: number[] = [];
    for (const fixture of fixtures)
      counts.push(
        await manager
          .getRepository(fixture.entity)
          .countBy({
            id: In(
              Array.from({ length: fixture.count }, (_, index) =>
                seedId(fixture.start + index),
              ),
            ),
          }),
      );
    if (counts.every((count, index) => count === fixtures[index].count))
      return { created: false, records: 36 };
    if (counts.some((count) => count > 0))
      throw new Error(
        'Partial demo fixture exists; no existing records were modified',
      );
    const emails = [
      'admin',
      'staff1',
      'staff2',
      'staff3',
      'passenger1',
      'passenger2',
      'passenger3',
      'passenger4',
      'passenger5',
    ];
    for (const [index, name] of emails.entries())
      await manager
        .getRepository(User)
        .insert({
          id: seedId(index + 1),
          email: `${name}@airport.example`,
          passwordHash: await hasher.hash(password),
          role:
            index === 0
              ? UserRole.ADMIN
              : index < 4
                ? UserRole.STAFF
                : UserRole.PASSENGER,
        });
    const routes = [
      ['CAI', 'DXB'],
      ['DXB', 'LHR'],
      ['LHR', 'CDG'],
      ['CDG', 'CAI'],
      ['CAI', 'JED'],
    ];
    for (const [index, route] of routes.entries()) {
      const departure = new Date(Date.now() + (7 + index) * 86400000);
      const seats = 30 + index * 10;
      await manager
        .getRepository(Flight)
        .insert({
          id: seedId(100 + index),
          flightNumber: `DEMO${101 + index}`,
          departureAirport: route[0],
          destinationAirport: route[1],
          departureTime: departure,
          arrivalTime: new Date(departure.getTime() + 3 * 3600000),
          airline: index % 2 ? 'Demo Airways' : 'Example Air',
          totalSeats: seats,
          availableSeats: seats - [2, 1, 1, 1, 0][index],
          status:
            index === 1
              ? FlightStatus.DELAYED
              : index === 4
                ? FlightStatus.CANCELED
                : FlightStatus.ON_TIME,
        });
    }
    for (let index = 0; index < 5; index++)
      await manager
        .getRepository(Passenger)
        .insert({
          id: seedId(200 + index),
          userId: seedId(5 + index),
          name: `Demo Passenger ${index + 1}`,
          passportNumber: `DEMO000${index + 1}`,
          nationality: ['Egyptian', 'British', 'French', 'Emirati', 'Saudi'][
            index
          ],
        });
    for (let index = 0; index < 3; index++)
      await manager
        .getRepository(Staff)
        .insert({
          id: seedId(300 + index),
          userId: seedId(2 + index),
          name: `Demo Staff ${index + 1}`,
          employeeId: `DEMO-EMP-${index + 1}`,
          staffRole: [
            StaffRole.PILOT,
            StaffRole.CABIN_CREW,
            StaffRole.GROUND_STAFF,
          ][index],
          assignedFlightId: seedId(100 + index),
        });
    for (let index = 0; index < 5; index++) {
      const flightIndex = index === 4 ? 0 : index;
      const seatNumber = index === 4 ? 2 : index === 0 ? 1 : index + 2;
      await manager
        .getRepository(Booking)
        .insert({
          id: seedId(400 + index),
          flightId: seedId(100 + flightIndex),
          passengerId: seedId(200 + index),
          seatNumber,
        });
      await manager
        .getRepository(Notification)
        .insert({
          id: seedId(600 + index),
          userId: seedId(5 + index),
          type: 'BOOKING_CONFIRMED',
          message: `Demo booking confirmed for DEMO${101 + flightIndex}, seat ${seatNumber}.`,
        });
    }
    for (let index = 0; index < 3; index++)
      await manager
        .getRepository(Baggage)
        .insert({
          id: seedId(500 + index),
          bookingId: seedId(400 + index),
          tagNumber: `DEMO-BAG-${index + 1}`,
          weightKg: 20 + index,
          status: BaggageStatus.CHECKED_IN,
        });
    await manager
      .getRepository(Notification)
      .insert({
        id: seedId(605),
        userId: seedId(6),
        type: 'FLIGHT_STATUS_CHANGED',
        message: 'Demo flight DEMO102 is DELAYED.',
      });
    return { created: true, records: 36 };
  });
}
