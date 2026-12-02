import mongoose from 'mongoose';

export const withIdempotency = async <T>(
  key: string | undefined,
  scope: string,
  fn: () => Promise<T>,
): Promise<T> => {
  if (!key) return fn();
  const coll = mongoose.connection.collection('idempotency_keys');
  const existing = await coll.findOne({ key, scope });
  if (existing?.result) return existing.result as T;
  const result = await fn();
  await coll.updateOne(
    { key, scope },
    { $setOnInsert: { key, scope, result, createdAt: new Date() } },
    { upsert: true },
  );
  return result;
};