import {
  EventModel,
  HouseModel,
  ParticipantModel,
  QuestionInstanceModel,
  RoomModel,
  ScoreLedgerModel,
  toId,
} from '../models';
import { isRedisReady, redis, redisKeys } from '../config/redis';

export interface IndividualRankEntry {
  rank: number;
  isTied: boolean;
  participantId: string;
  displayName: string;
  houseId: string | null;
  houseName: string | null;
  houseSlug: string | null;
  houseColor: string | null;
  totalScore: number;
  correctCount: number;
  isConnected: boolean;
}

export interface HouseMemberBrief {
  id: string;
  displayName: string;
  isConnected: boolean;
  isReady: boolean;
  totalScore: number;
}

export interface HouseRankEntry {
  rank: number;
  isTied: boolean;
  houseId: string;
  slug: string;
  name: string;
  primaryColor: string;
  secondaryColor: string;
  memberCount: number;
  onlineCount: number;
  totalRawPoints: number;
  averageScore: number;
  lastQuestionDelta: number;
  totalCorrectAnswers: number;
  members: HouseMemberBrief[];
}

export interface LeaderboardPayload {
  eventId: string;
  mode: string;
  updatedAt: string;
  lastQuestionInstanceId: string | null;
  individual: IndividualRankEntry[];
  houses: HouseRankEntry[];
  winningHouse: HouseRankEntry | null;
  champion: IndividualRankEntry | null;
}

export async function computeLeaderboard(eventId: string, roomCode?: string): Promise<LeaderboardPayload> {
  const [event, room, housesRaw, participants, instances, ledger] = await Promise.all([
    EventModel.findById(eventId).lean<any>(),
    RoomModel.findOne({ eventId }).lean<any>(),
    HouseModel.find({ eventId }).sort({ slug: 1 }).lean<any>(),
    ParticipantModel.find({ eventId, isRemoved: false })
      .sort({ totalScore: -1, correctCount: -1, joinedAt: 1 })
      .lean<any>(),
    QuestionInstanceModel.find({ eventId }).sort({ orderIndex: 1 }).lean<any>(),
    ScoreLedgerModel.find({ eventId }).lean<any>(),
  ]);

  if (!event) {
    throw new Error('Event not found');
  }

  const houseById = new Map<string, any>();
  for (const h of housesRaw) houseById.set(toId(h), h);

  const individual: IndividualRankEntry[] = [];
  for (let i = 0; i < participants.length; i++) {
    const p = participants[i];
    const h = p.houseId ? houseById.get(String(p.houseId)) : null;
    const prev = individual[i - 1];
    const sameAsPrev = prev && prev.totalScore === p.totalScore && prev.correctCount === p.correctCount;
    const rank = sameAsPrev ? prev.rank : i + 1;
    if (sameAsPrev) prev.isTied = true;
    individual.push({
      rank,
      isTied: sameAsPrev ? true : false,
      participantId: toId(p),
      displayName: p.displayName,
      houseId: p.houseId ? String(p.houseId) : null,
      houseName: h?.name ?? null,
      houseSlug: h?.slug ?? null,
      houseColor: h?.primaryColor ?? null,
      totalScore: p.totalScore,
      correctCount: p.correctCount,
      isConnected: p.isConnected,
    });
  }

  const latestInstance = instances.length > 0 ? instances[instances.length - 1] : null;
  const latestInstanceId = latestInstance ? toId(latestInstance) : null;

  const houseStats = new Map<
    string,
    {
      rawPoints: number;
      normalizedTotal: number;
      lastDelta: number;
      correctAnswers: number;
      memberCount: number;
      onlineCount: number;
      members: HouseMemberBrief[];
    }
  >();

  for (const h of housesRaw) {
    houseStats.set(toId(h), {
      rawPoints: 0,
      normalizedTotal: 0,
      lastDelta: 0,
      correctAnswers: 0,
      memberCount: 0,
      onlineCount: 0,
      members: [],
    });
  }

  for (const p of participants) {
    if (p.houseId && houseStats.has(String(p.houseId))) {
      const s = houseStats.get(String(p.houseId))!;
      s.memberCount += 1;
      if (p.isConnected) s.onlineCount += 1;
      s.correctAnswers += p.correctCount;
      s.members.push({
        id: toId(p),
        displayName: p.displayName,
        isConnected: p.isConnected,
        isReady: p.isReady,
        totalScore: p.totalScore,
      });
    }
  }

  const eligibleByInstance = new Map<string, Record<string, number>>();
  for (const qi of instances) {
    eligibleByInstance.set(toId(qi), (qi.eligibleCounts as Record<string, number>) || {});
  }

  for (const entry of ledger) {
    if (!entry.houseId || !houseStats.has(String(entry.houseId))) continue;
    const s = houseStats.get(String(entry.houseId))!;
    s.rawPoints += entry.pointsDelta;
    const frozenCounts = eligibleByInstance.get(String(entry.questionInstanceId));
    const denom = Math.max(1, frozenCounts?.[String(entry.houseId)] ?? s.memberCount ?? 1);
    const delta = entry.pointsDelta / denom;
    s.normalizedTotal += delta;
    if (latestInstanceId && String(entry.questionInstanceId) === latestInstanceId) {
      s.lastDelta += delta;
    }
  }

  const houseRows = housesRaw.map((h: any) => {
    const hid = toId(h);
    const s = houseStats.get(hid)!;
    return {
      houseId: hid,
      slug: h.slug,
      name: h.name,
      primaryColor: h.primaryColor,
      secondaryColor: h.secondaryColor,
      memberCount: s.memberCount,
      onlineCount: s.onlineCount,
      totalRawPoints: s.rawPoints,
      averageScore: Math.round(s.normalizedTotal),
      lastQuestionDelta: Math.round(s.lastDelta),
      totalCorrectAnswers: s.correctAnswers,
      members: s.members,
    };
  });

  houseRows.sort((a: any, b: any) => {
    if (b.averageScore !== a.averageScore) return b.averageScore - a.averageScore;
    if (b.totalCorrectAnswers !== a.totalCorrectAnswers) return b.totalCorrectAnswers - a.totalCorrectAnswers;
    return a.name.localeCompare(b.name);
  });

  const houses: HouseRankEntry[] = [];
  for (let i = 0; i < houseRows.length; i++) {
    const r = houseRows[i];
    const prev = houses[i - 1];
    const sameAsPrev =
      prev && prev.averageScore === r.averageScore && prev.totalCorrectAnswers === r.totalCorrectAnswers;
    const rank = sameAsPrev ? prev.rank : i + 1;
    if (sameAsPrev) prev.isTied = true;
    houses.push({
      rank,
      isTied: sameAsPrev ? true : false,
      ...r,
    });
  }

  const payload: LeaderboardPayload = {
    eventId: toId(event),
    mode: event.mode,
    updatedAt: new Date().toISOString(),
    lastQuestionInstanceId: latestInstanceId,
    individual,
    houses,
    winningHouse: houses.length > 0 ? houses[0] : null,
    champion: individual.length > 0 ? individual[0] : null,
  };

  const code = roomCode || room?.code;
  if (code && isRedisReady()) {
    try {
      await redis.set(redisKeys.roomLeaderboard(code), JSON.stringify(payload), 'EX', 300);
    } catch {
      // non-fatal
    }
  }

  return payload;
}
