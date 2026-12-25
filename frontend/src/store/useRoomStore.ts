import { create } from 'zustand';
import {
  ActiveQuestion,
  HouseChatMessage,
  HouseInfo,
  LeaderboardPayload,
  MySubmission,
  RevealResult,
  RevealStats,
  RoomState,
} from '../types';

interface RoomStoreState {
  connected: boolean;
  roomState: RoomState | null;
  houseDistribution: HouseInfo[];
  answerCount: number;
  mySubmission: MySubmission | null;
  revealedResult: RevealResult | null;
  leaderboard: LeaderboardPayload | null;
  hostStats: RevealStats | null;
  clockOffsetMs: number;
  chatMessages: HouseChatMessage[];
  typingUsers: Record<string, string>;
  unreadChatCount: number;
  setConnected: (connected: boolean) => void;
  applyRoomState: (state: RoomState) => void;
  setActiveQuestion: (q: ActiveQuestion) => void;
  setCounts: (data: { total: number; connected: number; ready?: number; houses?: HouseInfo[] }) => void;
  setAnswerCount: (count: number) => void;
  setMySubmission: (sub: MySubmission | null) => void;
  setRevealedResult: (res: RevealResult | null) => void;
  setLeaderboard: (lb: LeaderboardPayload) => void;
  setHostStats: (stats: RevealStats | null) => void;
  markQuestionClosed: (instanceId: string) => void;
  patchRoomState: (partial: Partial<RoomState>) => void;
  addChatMessage: (msg: HouseChatMessage, countUnread?: boolean) => void;
  updateMessageReactions: (messageId: string, reactions: Record<string, string[]>) => void;
  setTypingUser: (participantId: string, displayName: string, isTyping: boolean) => void;
  clearUnreadChat: () => void;
}

export const useRoomStore = create<RoomStoreState>((set) => ({
  connected: false,
  roomState: null,
  houseDistribution: [],
  answerCount: 0,
  mySubmission: null,
  revealedResult: null,
  leaderboard: null,
  hostStats: null,
  clockOffsetMs: 0,
  chatMessages: [],
  typingUsers: {},
  unreadChatCount: 0,
  setConnected: (connected) => set({ connected }),
  applyRoomState: (state) => {
    const serverMs = new Date(state.serverNow).getTime();
    const offset = Number.isFinite(serverMs) ? serverMs - Date.now() : 0;
    set((s) => ({
      roomState: state,
      houseDistribution: state.houses?.length ? state.houses : s.houseDistribution,
      answerCount: state.answerCount ?? 0,
      mySubmission: state.mySubmission ?? null,
      revealedResult: state.revealedResult ?? null,
      leaderboard: state.leaderboard ?? s.leaderboard,
      chatMessages: state.houseMessages ?? s.chatMessages,
      clockOffsetMs: offset,
    }));
  },
  setActiveQuestion: (q) => {
    const serverMs = new Date(q.serverNow).getTime();
    const offset = Number.isFinite(serverMs) ? serverMs - Date.now() : 0;
    set((s) => ({
      clockOffsetMs: offset,
      answerCount: 0,
      mySubmission: null,
      revealedResult: null,
      hostStats: null,
      roomState: s.roomState
        ? {
            ...s.roomState,
            status: 'LIVE',
            currentIndex: q.orderIndex,
            totalQuestions: q.totalQuestions,
            leaderboardShown: false,
            activeQuestion: { ...q, status: 'ACTIVE' },
          }
        : null,
    }));
  },
  setCounts: (data) =>
    set((s) => ({
      houseDistribution: data.houses ?? s.houseDistribution,
      roomState: s.roomState
        ? {
            ...s.roomState,
            participantCount: data.total,
            connectedCount: data.connected,
          }
        : null,
    })),
  setAnswerCount: (count) => set({ answerCount: count }),
  setMySubmission: (sub) => set({ mySubmission: sub }),
  setRevealedResult: (res) =>
    set((s) => ({
      revealedResult: res,
      roomState:
        s.roomState && s.roomState.activeQuestion && res && s.roomState.activeQuestion.instanceId === res.instanceId
          ? {
              ...s.roomState,
              activeQuestion: { ...s.roomState.activeQuestion, status: 'REVEALED' },
            }
          : s.roomState,
    })),
  setLeaderboard: (lb) => set({ leaderboard: lb }),
  setHostStats: (stats) => set({ hostStats: stats }),
  markQuestionClosed: (instanceId) =>
    set((s) => ({
      roomState:
        s.roomState && s.roomState.activeQuestion && s.roomState.activeQuestion.instanceId === instanceId
          ? {
              ...s.roomState,
              activeQuestion: { ...s.roomState.activeQuestion, status: 'CLOSED' },
            }
          : s.roomState,
    })),
  patchRoomState: (partial) =>
    set((s) => ({
      roomState: s.roomState ? { ...s.roomState, ...partial } : null,
    })),
  addChatMessage: (msg, countUnread = false) =>
    set((s) => {
      if (s.chatMessages.some((m) => m.id === msg.id)) return s;
      return {
        chatMessages: [...s.chatMessages, msg],
        unreadChatCount: countUnread ? s.unreadChatCount + 1 : s.unreadChatCount,
      };
    }),
  updateMessageReactions: (messageId, reactions) =>
    set((s) => ({
      chatMessages: s.chatMessages.map((m) => (m.id === messageId ? { ...m, reactions } : m)),
    })),
  setTypingUser: (participantId, displayName, isTyping) =>
    set((s) => {
      const next = { ...s.typingUsers };
      if (isTyping) next[participantId] = displayName;
      else delete next[participantId];
      return { typingUsers: next };
    }),
  clearUnreadChat: () => set({ unreadChatCount: 0 }),
}));
