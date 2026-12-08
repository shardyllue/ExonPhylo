export interface MapWithConcurrencyProps<T, R> {
  items: T[];
  concurrency: number;
  mapper: (item: T, index: number) => Promise<R>;
}

/** Maps items concurrently while preserving their original order. */
export async function mapWithConcurrency<T, R>(
  props: MapWithConcurrencyProps<T, R>,
): Promise<R[]> {
  const { items, concurrency, mapper } = props;

  if (!Number.isInteger(concurrency) || concurrency < 1) {
    throw new Error("Concurrency must be a positive integer");
  }

  const results: R[] = new Array(items.length);
  let nextIndex = 0;

  const worker = async (): Promise<void> => {
    while (true) {
      const index = nextIndex;
      nextIndex += 1;

      if (index >= items.length) {
        return;
      }

      results[index] = await mapper(items[index], index);
    }
  };

  await Promise.all(
    Array.from(
      { length: Math.min(concurrency, items.length) },
      () => worker(),
    ),
  );

  return results;
}
