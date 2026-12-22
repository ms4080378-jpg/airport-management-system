import type { DataSource } from 'typeorm';

const { createLoaders } = await import(
  /* @vite-ignore */ new URL(
    '../dist/dataloaders/dataloaders.js',
    import.meta.url,
  ).href
);

it('batches 3 IDs into one query, preserves order and isolates requests', async () => {
  const findBy = vi.fn().mockResolvedValue([{ id: 'second' }, { id: 'first' }]);
  const db = { getRepository: () => ({ findBy }) } as unknown as DataSource;
  const firstRequest = createLoaders(db);
  expect(
    await Promise.all(
      ['first', 'second', 'missing', 'first'].map((id) =>
        firstRequest.flight.load(id),
      ),
    ),
  ).toEqual([{ id: 'first' }, { id: 'second' }, null, { id: 'first' }]);
  expect(findBy).toHaveBeenCalledTimes(1);
  await firstRequest.flight.load('first');
  expect(findBy).toHaveBeenCalledTimes(1);
  await createLoaders(db).flight.load('first');
  expect(findBy).toHaveBeenCalledTimes(2);
});
