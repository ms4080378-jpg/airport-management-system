import dataSource from './data-source.js';
import { seedDevelopment } from './development-seed.js';

try {
  if (process.env.NODE_ENV !== 'development')
    throw new Error('Seed requires NODE_ENV=development');
  await dataSource.initialize();
  const result = await seedDevelopment(
    dataSource,
    process.env.SEED_PASSWORD ?? '',
  );
  console.log(
    result.created
      ? `Created ${result.records} demo records.`
      : 'Demo records already exist; nothing changed.',
  );
} catch (error) {
  console.error(
    error instanceof Error && !('query' in error)
      ? error.message
      : 'Seed failed; all changes were rolled back. Check for conflicting demo identifiers.',
  );
  process.exitCode = 1;
} finally {
  if (dataSource.isInitialized) await dataSource.destroy();
}
