import 'reflect-metadata';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { randomBytes } from 'node:crypto';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { hash } from 'bcryptjs';
import request from 'supertest';

const { Client } = createRequire(import.meta.url)('pg');
const compiled = (path: string) =>
  import(
    /* @vite-ignore */ new URL(`../dist/${path}.js`, import.meta.url).href
  );
const structure = readFileSync(
  new URL('../database-scripts/Database.sql', import.meta.url),
  'utf8',
);
const seed = readFileSync(
  new URL('../database-scripts/Seed.sql', import.meta.url),
  'utf8',
);
const tables = [
  'users',
  'flights',
  'passengers',
  'staff',
  'bookings',
  'baggage',
  'notifications',
];
const id = (value: number) =>
  `a1700000-0000-4000-8000-${String(value).padStart(12, '0')}`;

describe('Portable SQL database delivery', () => {
  let sql: any;
  let migrated: any;
  let migrator: DataSource;
  let sqlOrm: DataSource;
  let app: INestApplication;
  const password = randomBytes(24).toString('base64url');

  async function schema(client: any) {
    const queries = {
      columns: `SELECT c.relname AS table_name, a.attname AS column_name, format_type(a.atttypid,a.atttypmod) AS type, a.attnotnull, a.attidentity, pg_get_expr(d.adbin,d.adrelid) AS default_value FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace JOIN pg_attribute a ON a.attrelid=c.oid LEFT JOIN pg_attrdef d ON d.adrelid=c.oid AND d.adnum=a.attnum WHERE n.nspname='public' AND c.relkind='r' AND a.attnum>0 AND NOT a.attisdropped ORDER BY c.relname,a.attnum`,
      constraints: `SELECT t.relname AS table_name,c.conname,c.contype,pg_get_constraintdef(c.oid) AS definition FROM pg_constraint c JOIN pg_class t ON t.oid=c.conrelid JOIN pg_namespace n ON n.oid=t.relnamespace WHERE n.nspname='public' ORDER BY t.relname,c.conname`,
      indexes: `SELECT tablename,indexname,indexdef FROM pg_indexes WHERE schemaname='public' ORDER BY tablename,indexname`,
      sequences: `SELECT sequencename,data_type,start_value,min_value,max_value,increment_by,cycle,cache_size FROM pg_sequences WHERE schemaname='public' ORDER BY sequencename`,
      enums: `SELECT t.typname,e.enumlabel,e.enumsortorder FROM pg_type t JOIN pg_enum e ON e.enumtypid=t.oid JOIN pg_namespace n ON n.oid=t.typnamespace WHERE n.nspname='public' ORDER BY t.typname,e.enumsortorder`,
      extensions:
        'SELECT extname,extversion FROM pg_extension ORDER BY extname',
    };
    const result: Record<string, unknown> = {};
    for (const [name, query] of Object.entries(queries))
      result[name] = (await client.query(query)).rows;
    return result;
  }
  async function dataSnapshot() {
    const snapshot: Record<string, unknown> = {};
    for (const table of tables)
      snapshot[table] = (
        await sql.query(`SELECT * FROM public."${table}" ORDER BY id`)
      ).rows;
    return snapshot;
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
    const suffix = `${Date.now()}_${randomBytes(3).toString('hex')}`;
    const sqlDatabase = `airport_sql_test_${suffix}`;
    const migrationDatabase = `airport_migration_test_${suffix}`;
    const maintenance = new Client({ ...connection, database: 'postgres' });
    await maintenance.connect();
    try {
      await maintenance.query(`CREATE DATABASE "${sqlDatabase}"`);
      await maintenance.query(`CREATE DATABASE "${migrationDatabase}"`);
    } finally {
      await maintenance.end();
    }
    sql = new Client({ ...connection, database: sqlDatabase });
    migrated = new Client({ ...connection, database: migrationDatabase });
    await sql.connect();
    await migrated.connect();
    expect(
      (
        await sql.query(
          "SELECT count(*)::int AS count FROM pg_tables WHERE schemaname='public'",
        )
      ).rows[0].count,
    ).toBe(0);
    await sql.query(structure);
    const { databaseOptions } = await compiled('database/options');
    const options = databaseOptions(config);
    migrator = new DataSource({
      ...options,
      database: migrationDatabase,
      schema: 'public',
    });
    await migrator.initialize();
    await migrator.runMigrations();
    sqlOrm = new DataSource({
      ...options,
      database: sqlDatabase,
      schema: 'public',
    });
    await sqlOrm.initialize();
    process.env.DB_NAME = sqlDatabase;
    process.env.DB_SCHEMA = 'public';
    process.env.JWT_SECRET = randomBytes(48).toString('base64url');
  }, 30000);

  afterAll(async () => {
    if (app) await app.close();
    if (sqlOrm?.isInitialized) await sqlOrm.destroy();
    if (migrator?.isInitialized) await migrator.destroy();
    if (sql) await sql.end();
    if (migrated) await migrated.end();
  });

  it('matches migration-created columns, keys, checks, indexes, enums, sequences and extensions', async () => {
    expect(await schema(sql)).toEqual(await schema(migrated));
    for (const metadata of sqlOrm.entityMetadatas) {
      await expect(
        sqlOrm.getRepository(metadata.target).find({ take: 1 }),
      ).resolves.toEqual([]);
    }
    expect(structure).not.toMatch(
      /\b(?:CREATE DATABASE|ALTER OWNER|OWNER TO|DROP\s+(?:DATABASE|TABLE))\b/i,
    );
    expect(structure).not.toMatch(/[A-Z]:[\\/]|mini_erp/i);
  });

  it('baselines the exact migration history and advances its serial sequence', async () => {
    expect(
      (
        await sql.query(
          'SELECT id,timestamp,name FROM public.migrations ORDER BY id',
        )
      ).rows,
    ).toEqual(
      (
        await migrated.query(
          'SELECT id,timestamp,name FROM public.migrations ORDER BY id',
        )
      ).rows,
    );
    expect(await sqlOrm.showMigrations()).toBe(false);
    expect(await sqlOrm.runMigrations()).toEqual([]);
    expect(
      Number(
        (
          await sql.query(
            "SELECT nextval(pg_get_serial_sequence('public.migrations','id')) AS id",
          )
        ).rows[0].id,
      ),
    ).toBe(3);
  });

  it('requires a runtime hash and applies optional fixtures twice without changing rows or dates', async () => {
    await expect(sql.query(seed)).rejects.toThrow('runtime-generated bcrypt');
    await sql.query('ROLLBACK');
    expect(
      (await sql.query('SELECT count(*)::int AS count FROM public.users'))
        .rows[0].count,
    ).toBe(0);
    await sql.query(
      "SELECT set_config('airport.seed_password_hash',$1,false)",
      [await hash(password, 12)],
    );
    await sql.query(seed);
    const first = await dataSnapshot();
    expect(
      Object.fromEntries(
        Object.entries(first).map(([table, rows]) => [
          table,
          (rows as unknown[]).length,
        ]),
      ),
    ).toEqual({
      users: 9,
      flights: 5,
      passengers: 5,
      staff: 3,
      bookings: 5,
      baggage: 3,
      notifications: 6,
    });
    expect(
      (first.flights as { departureTime: Date }[]).every(
        (flight) => flight.departureTime > new Date(),
      ),
    ).toBe(true);
    await sql.query("SELECT set_config('airport.seed_password_hash','',false)");
    await sql.query(seed);
    expect(await dataSnapshot()).toEqual(first);
  });

  it('enforces seat uniqueness, foreign keys and status checks in PostgreSQL', async () => {
    await expect(
      sql.query(
        'INSERT INTO public.bookings ("flightId","passengerId","seatNumber") VALUES ($1,$2,1)',
        [id(100), id(201)],
      ),
    ).rejects.toMatchObject({ code: '23505' });
    await expect(
      sql.query(
        'INSERT INTO public.bookings ("flightId","passengerId","seatNumber") VALUES ($1,$2,25)',
        [id(100), id(999)],
      ),
    ).rejects.toMatchObject({ code: '23503' });
    await expect(
      sql.query('UPDATE public.flights SET status=$1 WHERE id=$2', [
        'INVALID',
        id(100),
      ]),
    ).rejects.toMatchObject({ code: '23514' });
  });

  it('runs the real GraphQL application on the SQL-created database with login, relations, booking and cancellation', async () => {
    const { AppModule } = await compiled('app.module');
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication({ logger: false });
    await app.init();
    async function gql(query: string, variables = {}, token?: string) {
      const call = request(app.getHttpServer())
        .post('/graphql')
        .send({ query, variables });
      const response = await (token
        ? call.set('Authorization', `Bearer ${token}`)
        : call);
      expect(
        response.body.errors,
        JSON.stringify(response.body.errors),
      ).toBeUndefined();
      return response.body.data;
    }
    const tokens: Record<string, string> = {};
    for (const name of ['admin', 'staff1', 'passenger1']) {
      const result = await gql(
        'mutation($input:LoginInput!){login(input:$input){accessToken}}',
        { input: { email: `${name}@airport.example`, password } },
      );
      tokens[name] = result.login.accessToken;
    }
    expect(
      (
        await gql(
          '{flightsList{total} staffList{id} passengersList{id}}',
          {},
          tokens.admin,
        )
      ).flightsList.total,
    ).toBe(5);
    expect(
      (await gql('{flightsList{total}}', {}, tokens.staff1)).flightsList.total,
    ).toBe(1);
    const passenger = await gql(
      '{passenger{bookings{seatNumber flight{flightNumber} baggage{tagNumber}}}}',
      {},
      tokens.passenger1,
    );
    expect(passenger.passenger.bookings).toHaveLength(1);
    expect(passenger.passenger.bookings[0].baggage).toHaveLength(1);
    const booking = await gql(
      'mutation($input:BookFlightInput!){bookFlight(input:$input){id flight{availableSeats}}}',
      { input: { flightId: id(103), seatNumber: 1 } },
      tokens.passenger1,
    );
    expect(booking.bookFlight.flight.availableSeats).toBe(58);
    expect(
      (
        await gql(
          'mutation($id:ID!){cancelBooking(id:$id)}',
          { id: booking.bookFlight.id },
          tokens.passenger1,
        )
      ).cancelBooking,
    ).toBe(true);
    expect(
      (
        await gql(
          'query($id:ID!){flight(id:$id){availableSeats}}',
          { id: id(103) },
          tokens.passenger1,
        )
      ).flight.availableSeats,
    ).toBe(59);
  }, 15000);
});
