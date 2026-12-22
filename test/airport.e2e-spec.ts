import 'reflect-metadata';
import { createRequire } from 'node:module';
import { randomBytes } from 'node:crypto';
import { Test } from '@nestjs/testing';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { PasswordHasher, TokenService } from '@nestjs/authentication';
import type { INestApplication } from '@nestjs/common';
import { DataSource, In } from 'typeorm';
import request from 'supertest';
import { createClient } from 'graphql-ws';

const require = createRequire(import.meta.url);
const { Client } = require('pg');
// Load tsc output so decorators retain design:paramtypes in the real application.
const compiled = (path: string) =>
  import(
    /* @vite-ignore */ new URL(`../dist/${path}.js`, import.meta.url).href
  );

describe('Airport GraphQL API against PostgreSQL', () => {
  let app: INestApplication;
  let db: DataSource;
  let admin: string;
  let staffToken: string;
  let staffId: string;
  let flightId: string;
  let otherFlightId: string;
  let socketUrl: string;
  let throttleSpy: { mockRestore(): void };
  const people: { id: string; token: string; email: string }[] = [];
  const password = randomBytes(24).toString('base64url');
  const departure = new Date(Date.now() + 7 * 86400000);
  const arrival = new Date(departure.getTime() + 3 * 3600000);
  const loginQuery =
    'mutation($input:LoginInput!){login(input:$input){accessToken user{id email role} expiresIn}}';
  const createQuery =
    'mutation($input:CreateFlightInput!){createFlight(input:$input){id flightNumber totalSeats availableSeats status}}';
  const bookQuery =
    'mutation($input:BookFlightInput!){bookFlight(input:$input){id flightId passengerId seatNumber bookedAt}}';
  const flightInput = (flightNumber: string, totalSeats = 4) => ({
    flightNumber,
    departureAirport: 'CAI',
    destinationAirport: 'DXB',
    departureTime: departure.toISOString(),
    arrivalTime: arrival.toISOString(),
    airline: 'Test Air',
    totalSeats,
  });
  function gql(query: string, variables = {}, token?: string) {
    const call = request(app.getHttpServer())
      .post('/graphql')
      .send({ query, variables });
    return token ? call.set('Authorization', `Bearer ${token}`) : call;
  }
  function data(response: { body: any }) {
    expect(
      response.body.errors,
      JSON.stringify(response.body.errors),
    ).toBeUndefined();
    return response.body.data;
  }
  async function createFlight(code: string, capacity = 4) {
    return data(
      await gql(createQuery, { input: flightInput(code, capacity) }, admin),
    ).createFlight;
  }
  async function status(id: string, value: string, token = admin) {
    return gql(
      'mutation($id:ID!,$status:FlightStatus!){updateFlightStatus(id:$id,status:$status){id status}}',
      { id, status: value },
      token,
    );
  }

  beforeAll(async () => {
    await ConfigModule.forRoot();
    const config = new ConfigService();
    const connection = {
      host: config.get('DB_HOST'),
      port: Number(config.get('DB_PORT')),
      user: config.get('DB_USER'),
      password: config.get('DB_PASSWORD'),
    };
    const maintenance = new Client({ ...connection, database: 'postgres' });
    await maintenance.connect();
    // A fixed, explicitly isolated test database. Never drop a database or schema.
    if (
      !(
        await maintenance.query(
          'SELECT 1 FROM pg_database WHERE datname = $1',
          ['airport_management_test'],
        )
      ).rowCount
    )
      await maintenance.query('CREATE DATABASE airport_management_test');
    await maintenance.end();
    process.env.DB_NAME = 'airport_management_test';
    process.env.DB_SCHEMA = `test_${Date.now()}`;
    process.env.JWT_SECRET = randomBytes(48).toString('base64url');
    const setup = new Client({
      ...connection,
      database: 'airport_management_test',
    });
    await setup.connect();
    await setup.query(`CREATE SCHEMA "${process.env.DB_SCHEMA}"`);
    await setup.end();
    const { databaseOptions } = await compiled('database/options');
    const migrations = new DataSource(databaseOptions(new ConfigService()));
    await migrations.initialize();
    await migrations.runMigrations();
    await migrations.destroy();
    const { AppModule } = await compiled('app.module');
    const { GraphqlThrottlerGuard } = await compiled(
      'auth/graphql-throttler.guard',
    );
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication({ logger: false });
    await app.listen(0, '127.0.0.1');
    throttleSpy = vi
      .spyOn(app.get<any>(GraphqlThrottlerGuard), 'canActivate')
      .mockResolvedValue(true);
    socketUrl = (await app.getUrl()).replace('http:', 'ws:') + '/graphql';
    db = app.get(DataSource);
    const { BcryptPasswordHasher } = await compiled(
      'auth/bcrypt-password.hasher',
    );
    expect(app.get(PasswordHasher)).toBeInstanceOf(BcryptPasswordHasher);
    const { User } = await compiled('users/user.entity');
    const user = await db.getRepository(User).save({
      email: 'admin@example.test',
      passwordHash: await app.get(PasswordHasher).hash(password),
      role: 'ADMIN',
    });
    admin = (await app.get(TokenService).issue(user.id)).accessToken;
    const registration =
      'mutation($input:RegisterPassengerInput!){registerPassenger(input:$input){id name passportNumber nationality}}';
    for (let i = 0; i < 8; i++) {
      const email = `passenger${i}@example.test`;
      const profile = data(
        await gql(registration, {
          input: {
            email,
            password,
            name: `Passenger ${i}`,
            passportNumber: `PASS000${i}`,
            nationality: 'Egyptian',
          },
        }),
      ).registerPassenger;
      const token = data(await gql(loginQuery, { input: { email, password } }))
        .login.accessToken;
      people.push({ id: profile.id, token, email });
    }
    flightId = (await createFlight('MS100')).id;
    otherFlightId = (await createFlight('MS200')).id;
    const staff = data(
      await gql(
        'mutation($input:CreateStaffInput!){createStaff(input:$input){id employeeId staffRole}}',
        {
          input: {
            email: 'pilot@example.test',
            password,
            name: 'Test Pilot',
            employeeId: 'EMP001',
            staffRole: 'PILOT',
          },
        },
        admin,
      ),
    ).createStaff;
    staffId = staff.id;
    data(
      await gql(
        'mutation($id:ID!,$flightId:ID){assignStaff(id:$id,flightId:$flightId){id assignedFlightId}}',
        { id: staffId, flightId },
        admin,
      ),
    );
    staffToken = data(
      await gql(loginQuery, {
        input: { email: 'pilot@example.test', password },
      }),
    ).login.accessToken;
  }, 60000);

  afterAll(async () => {
    // Retain the isolated test schema for diagnosis. No destructive cleanup.
    if (app) await app.close();
  });

  it('serves a public health query and authenticates accounts without exposing hashes', async () => {
    expect(data(await gql('{apiStatus}')).apiStatus).toContain('working');
    const result = data(
      await gql(loginQuery, { input: { email: people[0].email, password } }),
    ).login;
    expect(result.user.role).toBe('PASSENGER');
    expect(result.expiresIn).toBe(900);
    expect(JSON.stringify(result)).not.toContain('passwordHash');
    const invalid = await gql(loginQuery, {
      input: { email: people[0].email, password: 'wrong' },
    });
    expect(invalid.body.errors[0].extensions.code).toBe('UNAUTHENTICATED');
    const hash = await gql('{me{passwordHash}}', {}, people[0].token);
    expect(hash.body.errors).toBeDefined();
  });
  it('rejects unauthenticated requests, invalid tokens and privilege escalation', async () => {
    expect((await gql('{me{id}}')).body.errors[0].extensions.code).toBe(
      'UNAUTHENTICATED',
    );
    expect(
      (await gql('{me{id}}', {}, 'invalid')).body.errors[0].extensions.code,
    ).toBe('UNAUTHENTICATED');
    expect(
      (await gql(createQuery, { input: flightInput('NO100') }, people[0].token))
        .body.errors[0].extensions.code,
    ).toBe('FORBIDDEN');
    const escalation = await gql(
      'mutation($input:RegisterPassengerInput!){registerPassenger(input:$input){id}}',
      {
        input: {
          email: 'bad@example.test',
          password,
          name: 'Bad Actor',
          passportNumber: 'BAD1234',
          nationality: 'Egyptian',
          role: 'ADMIN',
        },
      },
    );
    expect(escalation.body.errors).toBeDefined();
  });
  it('validates registration and rolls back duplicate passenger/account creation', async () => {
    const query =
      'mutation($input:RegisterPassengerInput!){registerPassenger(input:$input){id}}';
    const input = {
      email: 'duplicate@example.test',
      password,
      name: 'Duplicate Person',
      passportNumber: 'PASS0000',
      nationality: 'Egyptian',
    };
    expect((await gql(query, { input })).body.errors[0].extensions.code).toBe(
      'CONFLICT',
    );
    const { User } = await compiled('users/user.entity');
    expect(await db.getRepository(User).countBy({ email: input.email })).toBe(
      0,
    );
    expect(
      (await gql(query, { input: { ...input, name: ' ', email: 'invalid' } }))
        .body.errors[0].extensions.code,
    ).toBe('BAD_REQUEST');
  });
  it('creates, updates, filters and paginates flights with stable ordering', async () => {
    const page = data(
      await gql(
        'query($filter:FlightFilterInput){flightsList(pagination:{page:1,limit:1},filter:$filter){total page limit items{id}}}',
        {
          filter: {
            destinationAirport: 'DXB',
            airline: 'test air',
            departureDate: departure.toISOString().slice(0, 10),
            departureFrom: new Date(departure.getTime() - 1).toISOString(),
            departureTo: new Date(departure.getTime() + 1).toISOString(),
          },
        },
        admin,
      ),
    ).flightsList;
    expect(page.total).toBe(2);
    expect(page.items).toHaveLength(1);
    expect(page.limit).toBe(1);
    const page2 = data(
      await gql(
        '{flightsList(pagination:{page:2,limit:1}){items{id}}}',
        {},
        admin,
      ),
    ).flightsList;
    expect(page2.items[0].id).not.toBe(page.items[0].id);
    const updated = data(
      await gql(
        'mutation($id:ID!){updateFlight(id:$id,input:{airline:"Updated Air",totalSeats:5}){airline totalSeats availableSeats}}',
        { id: otherFlightId },
        admin,
      ),
    ).updateFlight;
    expect(updated).toEqual({
      airline: 'Updated Air',
      totalSeats: 5,
      availableSeats: 5,
    });
    expect(
      data(
        await gql(
          '{flightsList(filter:{destinationAirport:"JFK"}){total}}',
          {},
          admin,
        ),
      ).flightsList.total,
    ).toBe(0);
  });
  it('rejects invalid dates, routes, capacities, explicit null patches and duplicate flight numbers', async () => {
    for (const invalid of [
      { totalSeats: 0 },
      { arrivalTime: departure.toISOString() },
      { destinationAirport: 'CAI' },
    ]) {
      expect(
        (
          await gql(
            createQuery,
            { input: { ...flightInput('BAD100'), ...invalid } },
            admin,
          )
        ).body.errors[0].extensions.code,
      ).toBe('BAD_REQUEST');
    }
    expect(
      (await gql(createQuery, { input: flightInput('MS100') }, admin)).body
        .errors[0].extensions.code,
    ).toBe('CONFLICT');
    expect(
      (
        await gql(
          'mutation($id:ID!){updateFlight(id:$id,input:{airline:null}){id}}',
          { id: flightId },
          admin,
        )
      ).body.errors[0].extensions.code,
    ).toBe('BAD_REQUEST');
    expect(
      (
        await gql(
          '{flightsList(filter:{departureDate:"2026-02-30"}){total}}',
          {},
          admin,
        )
      ).body.errors[0].extensions.code,
    ).toBe('BAD_REQUEST');
    expect(
      (
        await gql(
          '{flight(id:"00000000-0000-4000-8000-000000000001"){id}}',
          {},
          admin,
        )
      ).body.errors[0].extensions.code,
    ).toBe('NOT_FOUND');
    expect(
      (await gql('{flightsList(pagination:{limit:101}){total}}', {}, admin))
        .body.errors[0].extensions.code,
    ).toBe('BAD_REQUEST');
  });
  it('restricts staff to their assigned flight and passenger data to its owner', async () => {
    const list = data(await gql('{flightsList{items{id}}}', {}, staffToken))
      .flightsList.items;
    expect(list.map((f: { id: string }) => f.id)).toEqual([flightId]);
    expect(
      (
        await gql(
          'query($id:ID!){flight(id:$id){id}}',
          { id: otherFlightId },
          staffToken,
        )
      ).body.errors[0].extensions.code,
    ).toBe('FORBIDDEN');
    expect(
      (await status(otherFlightId, 'DELAYED', staffToken)).body.errors[0]
        .extensions.code,
    ).toBe('FORBIDDEN');
    expect(
      (
        await gql(
          'query($id:ID!){passenger(id:$id){id}}',
          { id: people[1].id },
          people[0].token,
        )
      ).body.errors[0].extensions.code,
    ).toBe('FORBIDDEN');
    expect(
      (await gql('{passengersList{id}}', {}, staffToken)).body.errors[0]
        .extensions.code,
    ).toBe('FORBIDDEN');
    expect(
      (
        await gql(
          'query($id:ID!){flight(id:$id){bookings{id}}}',
          { id: flightId },
          people[0].token,
        )
      ).body.errors[0].extensions.code,
    ).toBe('FORBIDDEN');
  });
  it('books seats, prevents duplicate seats/passengers and maintains availableSeats', async () => {
    const booking = data(
      await gql(
        bookQuery,
        { input: { flightId, seatNumber: 1 } },
        people[0].token,
      ),
    ).bookFlight;
    expect(booking.seatNumber).toBe(1);
    expect(
      (
        await gql(
          bookQuery,
          { input: { flightId, seatNumber: 1 } },
          people[1].token,
        )
      ).body.errors[0].extensions.code,
    ).toBe('CONFLICT');
    expect(
      (
        await gql(
          bookQuery,
          { input: { flightId, seatNumber: 2 } },
          people[0].token,
        )
      ).body.errors[0].extensions.code,
    ).toBe('CONFLICT');
    expect(
      (
        await gql(
          bookQuery,
          { input: { flightId, passengerId: people[1].id } },
          people[0].token,
        )
      ).body.errors[0].extensions.code,
    ).toBe('FORBIDDEN');
    const own = data(
      await gql(
        '{bookingsList{id flight{id flightNumber} passenger{id}}}',
        {},
        people[0].token,
      ),
    ).bookingsList;
    expect(own).toHaveLength(1);
    expect(own[0].passenger.id).toBe(people[0].id);
    expect(
      data(
        await gql(
          'query($id:ID!){flight(id:$id){availableSeats}}',
          { id: flightId },
          admin,
        ),
      ).flight.availableSeats,
    ).toBe(3);
    expect(
      (
        await gql(
          'mutation($id:ID!){deleteFlight(id:$id)}',
          { id: flightId },
          admin,
        )
      ).body.errors[0].extensions.code,
    ).toBe('CONFLICT');
    expect(
      (
        await gql(
          'mutation($id:ID!){deletePassenger(id:$id)}',
          { id: people[0].id },
          admin,
        )
      ).body.errors[0].extensions.code,
    ).toBe('CONFLICT');
  });
  it('enforces unique seat and passenger constraints in the database itself', async () => {
    const { Booking } = await compiled('bookings/booking.entity');
    await expect(
      db
        .getRepository(Booking)
        .insert({ flightId, passengerId: people[1].id, seatNumber: 1 }),
    ).rejects.toMatchObject({ driverError: { code: '23505' } });
    await expect(
      db
        .getRepository(Booking)
        .insert({ flightId, passengerId: people[0].id, seatNumber: 2 }),
    ).rejects.toMatchObject({ driverError: { code: '23505' } });
  });
  it('serializes concurrent requests for the same seat and prevents overselling the last seats', async () => {
    const single = await createFlight('RACE1', 2);
    const collision = await Promise.all(
      people
        .slice(0, 2)
        .map((person) =>
          gql(
            bookQuery,
            { input: { flightId: single.id, seatNumber: 1 } },
            person.token,
          ),
        ),
    );
    expect(collision.filter((response) => !response.body.errors)).toHaveLength(
      1,
    );
    expect(collision.filter((response) => response.body.errors)).toHaveLength(
      1,
    );
    const last = await Promise.all(
      people
        .slice(2, 8)
        .map((person) =>
          gql(bookQuery, { input: { flightId: single.id } }, person.token),
        ),
    );
    expect(last.filter((response) => !response.body.errors)).toHaveLength(1);
    expect(
      data(
        await gql(
          'query($id:ID!){flight(id:$id){availableSeats bookings{seatNumber}}}',
          { id: single.id },
          admin,
        ),
      ).flight,
    ).toEqual({
      availableSeats: 0,
      bookings: expect.arrayContaining([{ seatNumber: 1 }, { seatNumber: 2 }]),
    });
  });
  it('blocks canceled flights and restores seats exactly once when canceling a booking', async () => {
    data(await status(otherFlightId, 'CANCELED'));
    expect(
      (
        await gql(
          bookQuery,
          { input: { flightId: otherFlightId } },
          people[0].token,
        )
      ).body.errors[0].extensions.code,
    ).toBe('CONFLICT');
    expect(
      data(
        await gql('{flightsList{items{id}}}', {}, people[0].token),
      ).flightsList.items.every((f: { id: string }) => f.id !== otherFlightId),
    ).toBe(true);
    const booking = data(
      await gql('{bookingsList{id flightId}}', {}, people[0].token),
    ).bookingsList.find((b: { flightId: string }) => b.flightId === flightId);
    const canceled = await Promise.all(
      [0, 1].map(() =>
        gql(
          'mutation($id:ID!){cancelBooking(id:$id)}',
          { id: booking.id },
          people[0].token,
        ),
      ),
    );
    expect(canceled.filter((response) => !response.body.errors)).toHaveLength(
      1,
    );
    expect(
      data(
        await gql(
          'query($id:ID!){flight(id:$id){availableSeats}}',
          { id: flightId },
          admin,
        ),
      ).flight.availableSeats,
    ).toBe(4);
  });
  it('preserves booked seat numbers when changing capacity', async () => {
    const flight = await createFlight('CAP100', 10);
    data(
      await gql(
        bookQuery,
        { input: { flightId: flight.id, seatNumber: 10 } },
        people[0].token,
      ),
    );
    expect(
      (
        await gql(
          'mutation($id:ID!){updateFlight(id:$id,input:{totalSeats:9}){id}}',
          { id: flight.id },
          admin,
        )
      ).body.errors[0].extensions.code,
    ).toBe('CONFLICT');
    expect(
      data(
        await gql(
          'mutation($id:ID!){updateFlight(id:$id,input:{totalSeats:12}){availableSeats}}',
          { id: flight.id },
          admin,
        ),
      ).updateFlight.availableSeats,
    ).toBe(11);
  });
  it('delivers a real authenticated graphql-ws status subscription', async () => {
    const { FlightEvents } = await compiled('flights/flight.events');
    const events = app.get<any>(FlightEvents);
    const original = events.subscribe.bind(events);
    let ready!: () => void;
    const listening = new Promise<void>((resolve) => {
      ready = resolve;
    });
    const spy = vi
      .spyOn(events, 'subscribe')
      .mockImplementation((...args: unknown[]) => {
        const iterator = original(...args);
        const next = iterator.next.bind(iterator);
        iterator.next = () => {
          const pending = next();
          ready();
          return pending;
        };
        return iterator;
      });
    const client = createClient({
      url: socketUrl,
      webSocketImpl: WebSocket,
      connectionParams: { authorization: `Bearer ${staffToken}` },
      retryAttempts: 0,
    });
    let dispose = () => {};
    let revoked!: (result: unknown) => void;
    const denied = new Promise<unknown>((resolve) => {
      revoked = resolve;
    });
    let received = false;
    const update = new Promise<any>((resolve, reject) => {
      dispose = client.subscribe(
        {
          query:
            'subscription($id:ID!){flightStatusUpdated(flightId:$id){flightId status updatedAt}}',
          variables: { id: flightId },
        },
        {
          next: (result) => {
            if (received) revoked(result);
            else {
              received = true;
              resolve(result);
            }
          },
          error: (error) => {
            if (received) revoked(error);
            else reject(error);
          },
          complete: () => {},
        },
      );
    });
    try {
      await listening;
      data(await status(flightId, 'DELAYED', staffToken));
      expect((await update).data.flightStatusUpdated).toMatchObject({
        flightId,
        status: 'DELAYED',
      });
      data(
        await gql(
          'mutation($id:ID!,$flightId:ID){assignStaff(id:$id,flightId:$flightId){id}}',
          { id: staffId, flightId: otherFlightId },
          admin,
        ),
      );
      data(await status(flightId, 'ON_TIME'));
      expect(JSON.stringify(await denied)).toContain('FORBIDDEN');
    } finally {
      data(
        await gql(
          'mutation($id:ID!,$flightId:ID){assignStaff(id:$id,flightId:$flightId){id}}',
          { id: staffId, flightId },
          admin,
        ),
      );
      dispose();
      await client.dispose();
      spy.mockRestore();
    }
  }, 10000);
  it('rejects subscriptions for unauthenticated callers and unassigned staff', async () => {
    for (const token of [undefined, staffToken]) {
      const client = createClient({
        url: socketUrl,
        webSocketImpl: WebSocket,
        connectionParams: token ? { authorization: `Bearer ${token}` } : {},
        retryAttempts: 0,
      });
      try {
        const result = await new Promise<any>((resolve) => {
          client.subscribe(
            {
              query:
                'subscription($id:ID!){flightStatusUpdated(flightId:$id){status}}',
              variables: { id: otherFlightId },
            },
            { next: resolve, error: resolve, complete: () => {} },
          );
        });
        expect(JSON.stringify(result)).toContain(
          token ? 'FORBIDDEN' : 'UNAUTHENTICATED',
        );
      } finally {
        await client.dispose();
      }
    }
  }, 10000);
  it('batches nested GraphQL relationships with request-local DataLoader caches', async () => {
    const spy = vi.spyOn(db.logger, 'logQuery');
    try {
      const query =
        '{flightsList{items{id bookings{id passenger{id name} flight{id}} staff{id}}}}';
      data(await gql(query, {}, admin));
      const selects = spy.mock.calls
        .map((args) => args[0])
        .filter((sql) => sql.startsWith('SELECT'));
      expect(selects.filter((sql) => sql.includes('"bookings"'))).toHaveLength(
        1,
      );
      expect(
        selects.filter((sql) => sql.includes('"passengers"')),
      ).toHaveLength(1);
      expect(selects.filter((sql) => sql.includes('"staff"'))).toHaveLength(1);
      spy.mockClear();
      data(await gql(query, {}, admin));
      expect(
        spy.mock.calls.filter((args) => args[0].includes('"passengers"')),
      ).toHaveLength(1);
    } finally {
      spy.mockRestore();
    }
  });
  it('keeps DataLoader results fresh across serial mutations in one operation', async () => {
    const flight = await createFlight('CACHE1', 3);
    const result = data(
      await gql(
        `mutation($flight:ID!,$p1:ID!,$p2:ID!){
      first:bookFlight(input:{flightId:$flight,passengerId:$p1}){flight{availableSeats}}
      second:bookFlight(input:{flightId:$flight,passengerId:$p2}){flight{availableSeats}}
    }`,
        { flight: flight.id, p1: people[0].id, p2: people[1].id },
        admin,
      ),
    );
    expect(result.first.flight.availableSeats).toBe(2);
    expect(result.second.flight.availableSeats).toBe(1);
  });
  it('delivers booking and flight-change notifications to a private local inbox', async () => {
    const inbox = data(
      await gql(
        '{notificationsList{userId type message}}',
        {},
        people[0].token,
      ),
    ).notificationsList;
    expect(
      inbox.some((item: { type: string }) => item.type === 'BOOKING_CONFIRMED'),
    ).toBe(true);
    expect(
      new Set(inbox.map((item: { userId: string }) => item.userId)).size,
    ).toBe(1);
    const { Flight } = await compiled('flights/flight.entity');
    const flight = await db
      .getRepository(Flight)
      .findOneByOrFail({ flightNumber: 'CAP100' });
    data(await status(flight.id, 'DELAYED'));
    expect(
      data(
        await gql('{notificationsList{type message}}', {}, people[0].token),
      ).notificationsList.some(
        (item: { type: string; message: string }) =>
          item.type === 'FLIGHT_STATUS_CHANGED' &&
          item.message.includes('CAP100'),
      ),
    ).toBe(true);
    expect(
      data(
        await gql('{notificationsList{message}}', {}, people[1].token),
      ).notificationsList.some((item: { message: string }) =>
        item.message.includes('CAP100'),
      ),
    ).toBe(false);
    expect(
      (await gql('{notificationsList{id}}', {}, staffToken)).body.errors[0]
        .extensions.code,
    ).toBe('FORBIDDEN');
  });
  it('tracks baggage with staff permissions, validates weight and preserves linked bookings', async () => {
    const booking = data(
      await gql(bookQuery, { input: { flightId } }, people[0].token),
    ).bookFlight;
    const query =
      'mutation($input:CheckInBaggageInput!){checkInBaggage(input:$input){id tagNumber weightKg status}}';
    expect(
      (
        await gql(
          query,
          { input: { bookingId: booking.id, weightKg: 33 } },
          staffToken,
        )
      ).body.errors[0].extensions.code,
    ).toBe('BAD_REQUEST');
    expect(
      (
        await gql(
          query,
          { input: { bookingId: booking.id, weightKg: 20 } },
          people[0].token,
        )
      ).body.errors[0].extensions.code,
    ).toBe('FORBIDDEN');
    const bag = data(
      await gql(
        query,
        { input: { bookingId: booking.id, weightKg: 20 } },
        staffToken,
      ),
    ).checkInBaggage;
    expect(bag.status).toBe('CHECKED_IN');
    expect(bag.tagNumber).toMatch(/^BAG-/);
    expect(
      data(
        await gql(
          'query($id:ID!){baggageList(bookingId:$id){id}}',
          { id: booking.id },
          people[0].token,
        ),
      ).baggageList,
    ).toEqual([{ id: bag.id }]);
    expect(
      (
        await gql(
          'query($id:ID!){baggageList(bookingId:$id){id}}',
          { id: booking.id },
          people[1].token,
        )
      ).body.errors[0].extensions.code,
    ).toBe('FORBIDDEN');
    data(
      await gql(
        'mutation($id:ID!){updateBaggageStatus(id:$id,status:LOADED){status}}',
        { id: bag.id },
        staffToken,
      ),
    );
    expect(
      (
        await gql(
          'mutation($id:ID!){cancelBooking(id:$id)}',
          { id: booking.id },
          people[0].token,
        )
      ).body.errors[0].extensions.code,
    ).toBe('CONFLICT');
    const own = data(
      await gql('{bookingsList{id baggage{id status}}}', {}, people[0].token),
    ).bookingsList.find((b: { id: string }) => b.id === booking.id);
    expect(own.baggage).toEqual([{ id: bag.id, status: 'LOADED' }]);
    data(
      await gql(
        'mutation($id:ID!){deleteBaggage(id:$id)}',
        { id: bag.id },
        staffToken,
      ),
    );
    data(
      await gql(
        'mutation($id:ID!){cancelBooking(id:$id)}',
        { id: booking.id },
        people[0].token,
      ),
    );
  });
  it('rechecks staff assignment inside the baggage transaction', async () => {
    const booking = data(
      await gql(bookQuery, { input: { flightId } }, people[0].token),
    ).bookFlight;
    const { AccessService } = await compiled('common/access.service');
    const { Staff } = await compiled('staff/staff.entity');
    const access = app.get<any>(AccessService);
    const original = access.flight.bind(access);
    const spy = vi
      .spyOn(access, 'flight')
      .mockImplementationOnce(async (...args: unknown[]) => {
        await original(...args);
        await db
          .getRepository(Staff)
          .update(staffId, { assignedFlightId: otherFlightId });
      });
    try {
      const result = await gql(
        'mutation($input:CheckInBaggageInput!){checkInBaggage(input:$input){id}}',
        { input: { bookingId: booking.id, weightKg: 20 } },
        staffToken,
      );
      expect(result.body.errors[0].extensions.code).toBe('FORBIDDEN');
    } finally {
      spy.mockRestore();
      await db
        .getRepository(Staff)
        .update(staffId, { assignedFlightId: flightId });
      data(
        await gql(
          'mutation($id:ID!){cancelBooking(id:$id)}',
          { id: booking.id },
          people[0].token,
        ),
      );
    }
  });
  it('batches repeated staff access checks on nested flight relations', async () => {
    const booking = data(
      await gql(bookQuery, { input: { flightId } }, people[0].token),
    ).bookFlight;
    const spy = vi.spyOn(db.logger, 'logQuery');
    try {
      data(
        await gql(
          '{bookingsList{flight{a:bookings{id} b:bookings{id} c:staff{id}}}}',
          {},
          staffToken,
        ),
      );
      expect(
        spy.mock.calls.filter(
          (args) =>
            args[0].startsWith('SELECT') && args[0].includes('"flights"'),
        ),
      ).toHaveLength(1);
      expect(
        spy.mock.calls.filter(
          (args) => args[0].startsWith('SELECT') && args[0].includes('"staff"'),
        ),
      ).toHaveLength(3);
    } finally {
      spy.mockRestore();
      data(
        await gql(
          'mutation($id:ID!){cancelBooking(id:$id)}',
          { id: booking.id },
          people[0].token,
        ),
      );
    }
  });
  it('creates repeatable development seeds without changing existing records', async () => {
    const { seedDevelopment, seedId } = await compiled(
      'database/development-seed',
    );
    const { BcryptPasswordHasher } = await compiled(
      'auth/bcrypt-password.hasher',
    );
    const { User } = await compiled('users/user.entity');
    const { Flight } = await compiled('flights/flight.entity');
    const snapshot = await db
      .getRepository(User)
      .find({ order: { id: 'ASC' } });
    const environment = process.env.NODE_ENV;
    process.env.NODE_ENV = 'development';
    try {
      expect(
        await seedDevelopment(db, password, new BcryptPasswordHasher(4)),
      ).toEqual({ created: true, records: 36 });
      const seeded = await db
        .getRepository(User)
        .createQueryBuilder('user')
        .addSelect('user.passwordHash')
        .where('user.id = :id', { id: seedId(1) })
        .getOneOrFail();
      expect(seeded.passwordHash).toMatch(/^\$2/);
      const state = await Promise.all(
        db.entityMetadatas.map((meta) =>
          db.getRepository(meta.target).find({ order: { id: 'ASC' } }),
        ),
      );
      expect(
        await seedDevelopment(db, password, new BcryptPasswordHasher(4)),
      ).toEqual({ created: false, records: 36 });
      const repeatedState = await Promise.all(
        db.entityMetadatas.map((meta) =>
          db.getRepository(meta.target).find({ order: { id: 'ASC' } }),
        ),
      );
      expect(repeatedState).toEqual(state);
      for (const user of snapshot)
        expect(await db.getRepository(User).findOneBy({ id: user.id })).toEqual(
          user,
        );
      const flights = await db
        .getRepository(Flight)
        .findBy({
          id: In(Array.from({ length: 5 }, (_, index) => seedId(100 + index))),
        });
      expect(flights).toHaveLength(5);
      expect(flights.every((flight) => flight.departureTime > new Date())).toBe(
        true,
      );
      process.env.NODE_ENV = 'production';
      await expect(seedDevelopment(db, password)).rejects.toThrow('restricted');
      process.env.NODE_ENV = 'development';
      await expect(
        seedDevelopment(
          { options: { database: 'mini_erp' } } as DataSource,
          password,
        ),
      ).rejects.toThrow('restricted');
    } finally {
      if (environment === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = environment;
    }
  });
  it('treats an empty update as a no-op and keeps omitted fields', async () => {
    const flight = data(
      await gql(
        'mutation($id:ID!){updateFlight(id:$id,input:{}){flightNumber departureAirport destinationAirport totalSeats}}',
        { id: flightId },
        admin,
      ),
    ).updateFlight;
    expect(flight).toEqual({
      flightNumber: 'MS100',
      departureAirport: 'CAI',
      destinationAirport: 'DXB',
      totalSeats: 4,
    });
    data(
      await gql(
        'mutation($id:ID!){updateStaff(id:$id,input:{}){id}}',
        { id: staffId },
        admin,
      ),
    );
    data(
      await gql(
        'mutation($id:ID!){updatePassenger(id:$id,input:{}){id}}',
        { id: people[0].id },
        admin,
      ),
    );
  });
  it('updates/deletes staff and passengers and unassigns staff when deleting an empty flight', async () => {
    data(
      await gql(
        'mutation($id:ID!){updateStaff(id:$id,input:{name:"Updated Pilot",staffRole:GROUND_STAFF}){id}}',
        { id: staffId },
        admin,
      ),
    );
    const empty = await createFlight('DEL100');
    data(
      await gql(
        'mutation($id:ID!,$flightId:ID){assignStaff(id:$id,flightId:$flightId){id}}',
        { id: staffId, flightId: empty.id },
        admin,
      ),
    );
    data(
      await gql(
        'mutation($id:ID!){deleteFlight(id:$id)}',
        { id: empty.id },
        admin,
      ),
    );
    expect(
      data(await gql('{staffList{assignedFlightId}}', {}, staffToken))
        .staffList[0].assignedFlightId,
    ).toBeNull();
    data(
      await gql(
        'mutation($id:ID!){updatePassenger(id:$id,input:{name:"Updated Passenger"}){name}}',
        { id: people[7].id },
        admin,
      ),
    );
    data(
      await gql(
        'mutation($id:ID!){deleteStaff(id:$id)}',
        { id: staffId },
        admin,
      ),
    );
    expect(
      (await gql('{me{id}}', {}, staffToken)).body.errors[0].extensions.code,
    ).toBe('UNAUTHENTICATED');
    // A fresh, unbooked account is safe to delete.
    const { User } = await compiled('users/user.entity');
    const { Passenger } = await compiled('passengers/passenger.entity');
    const account = await db.getRepository(User).save({
      email: 'delete@example.test',
      passwordHash: await app.get(PasswordHasher).hash(password),
      role: 'PASSENGER',
    });
    const profile = await db.getRepository(Passenger).save({
      userId: account.id,
      name: 'Delete Person',
      passportNumber: 'DEL0001',
      nationality: 'Egyptian',
    });
    data(
      await gql(
        'mutation($id:ID!){deletePassenger(id:$id)}',
        { id: profile.id },
        admin,
      ),
    );
    expect(
      await db.getRepository(User).findOneBy({ id: account.id }),
    ).toBeNull();
  });
  it('enforces the real login rate limit with a sanitized GraphQL error', async () => {
    throttleSpy.mockRestore();
    const codes: string[] = [];
    for (let i = 0; i < 11; i++) {
      const result = await gql(loginQuery, {
        input: { email: 'rate-limit@example.test', password: 'incorrect' },
      });
      codes.push(result.body.errors[0].extensions.code);
      expect(JSON.stringify(result.body)).not.toContain('stacktrace');
    }
    expect(codes.slice(0, 10)).toEqual(Array(10).fill('UNAUTHENTICATED'));
    expect(codes[10]).toBe('TOO_MANY_REQUESTS');
  });
});
