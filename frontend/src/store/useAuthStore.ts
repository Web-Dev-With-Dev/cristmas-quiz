import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { AdminUser, ParticipantInfo } from '../types';

interface AuthState {
  admin: AdminUser | null;
  adminToken: string | null;
  participantTokens: Record<string, string>; // roomCode -> jwt
  participants: Record<string, ParticipantInfo>; // roomCode -> info
  setAdmin: (admin: AdminUser | null, token?: string | null) => void;
  setParticipantSession: (roomCode: string, token: string, participant: ParticipantInfo) => void;
  updateParticipant: (roomCode: string, partial: Partial<ParticipantInfo>) => void;
  clearParticipant: (roomCode: string) => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      admin: null,
      adminToken: null,
      participantTokens: {},
      participants: {},
      setAdmin: (admin, token) =>
        set((s) => ({
          admin,
          adminToken: token !== undefined ? token : admin ? s.adminToken : null,
        })),
      setParticipantSession: (roomCode, token, participant) => {
        const code = roomCode.toUpperCase();
        set((s) => ({
          participantTokens: { ...s.participantTokens, [code]: token },
          participants: { ...s.participants, [code]: participant },
        }));
      },
      updateParticipant: (roomCode, partial) => {
        const code = roomCode.toUpperCase();
        set((s) => {
          const prev = s.participants[code];
          if (!prev) return s;
          return {
            participants: { ...s.participants, [code]: { ...prev, ...partial } },
          };
        });
      },
      clearParticipant: (roomCode) => {
        const code = roomCode.toUpperCase();
        set((s) => {
          const nextTokens = { ...s.participantTokens };
          const nextParts = { ...s.participants };
          delete nextTokens[code];
          delete nextParts[code];
          return { participantTokens: nextTokens, participants: nextParts };
        });
      },
    }),
    { name: 'gdgoc-hogwarts-auth' },
  ),
);
