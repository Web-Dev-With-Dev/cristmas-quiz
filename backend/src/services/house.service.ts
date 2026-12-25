import { HouseModel, ParticipantModel, toId } from '../models';

// Per-event async mutex to serialize concurrent house allocations strictly
const eventLocks = new Map<string, Promise<unknown>>();

export async function withEventLock<T>(eventId: string, fn: () => Promise<T>): Promise<T> {
  const prev = eventLocks.get(eventId) || Promise.resolve();
  let release!: () => void;
  const next = new Promise<void>((res) => {
    release = res;
  });
  eventLocks.set(eventId, prev.then(() => next));
  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (eventLocks.get(eventId) === next) {
      eventLocks.delete(eventId);
    }
  }
}

/**
 * Selects a balanced house so |max(houseSize) - min(houseSize)| <= 1.
 * Should be called inside `withEventLock(eventId, ...)` during participant join.
 */
export async function pickBalancedHouse(eventId: string) {
  const houses = await HouseModel.find({ eventId }).sort({ slug: 1 }).lean<any>();
  if (houses.length === 0) return null;

  const counts = await ParticipantModel.aggregate([
    { $match: { eventId, isRemoved: false, houseId: { $ne: null } } },
    { $group: { _id: '$houseId', count: { $sum: 1 } } },
  ]);

  const countMap = new Map<string, number>();
  for (const h of houses) countMap.set(toId(h), 0);
  for (const c of counts) {
    if (c._id) countMap.set(String(c._id), c.count);
  }

  let minCount = Infinity;
  for (const h of houses) {
    const val = countMap.get(toId(h)) ?? 0;
    if (val < minCount) minCount = val;
  }

  const candidates = houses.filter((h: any) => (countMap.get(toId(h)) ?? 0) === minCount);
  const chosen = candidates[Math.floor(Math.random() * candidates.length)];
  return { ...chosen, id: toId(chosen) };
}
