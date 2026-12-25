export interface HouseMemberBrief {
  id: string;
  displayName: string;
  isConnected: boolean;
  isReady?: boolean;
  totalScore: number;
}

export interface HouseInfo {
  id?: string;
  houseId?: string;
  slug: 'GRYFFINDOR' | 'SLYTHERIN' | 'HUFFLEPUFF' | 'RAVENCLAW' | string;
  name: string;
  primaryColor: string;
  secondaryColor: string;
  count?: number;
  onlineCount?: number;
  averageScore?: number;
  lastQuestionDelta?: number;
  members?: HouseMemberBrief[];
}

export interface HouseChatMessage {
  id: string;
  houseId: string;
  participantId: string;
  senderName: string;
  senderOnline: boolean;
  content: string;
  reactions: Record<string, string[]>;
  createdAt: string;
}

export interface ParticipantInfo {
  id: string;
  displayName: string;
  isReady?: boolean;
  totalScore: number;
  correctCount: number;
  house: HouseInfo | null;
}

export interface QuestionOptionPublic {
  id: string;
  label: string;
  text: string;
  orderIndex: number;
  isCorrect?: boolean;
}

export interface ActiveQuestion {
  instanceId: string;
  questionId: string;
  orderIndex: number;
  totalQuestions: number;
  roundTitle: string | null;
  type: 'SINGLE_CHOICE' | 'MULTIPLE_SELECT' | 'TRUE_FALSE' | 'TEXT' | 'CODE' | 'IMAGE' | string;
  prompt: string;
  codeSnippet: string | null;
  imageUrl: string | null;
  category: string;
  difficulty: string;
  timerSeconds: number;
  maxMarks: number;
  startedAt: string;
  deadlineAt: string;
  serverNow: string;
  status?: 'ACTIVE' | 'CLOSED' | 'REVEALED' | string;
  closedAt?: string | null;
  revealedAt?: string | null;
  options: QuestionOptionPublic[];
}

export interface MySubmission {
  answerId: string;
  questionInstanceId: string;
  selectedOptionIds: string[];
  answerText: string | null;
  submittedAt: string;
  isCorrect?: boolean;
  awardedPoints?: number;
}

export interface RevealStats {
  instanceId: string;
  totalResponses: number;
  correctCount: number;
  incorrectCount: number;
  distribution: Record<string, number>;
}

export interface RevealResult {
  instanceId: string;
  questionId: string;
  correctOptionIds: string[];
  correctAnswerText: string | null;
  explanation: string | null;
  stats: RevealStats | null;
}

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
  isConnected?: boolean;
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
  onlineCount?: number;
  totalRawPoints: number;
  averageScore: number;
  lastQuestionDelta?: number;
  totalCorrectAnswers: number;
  members?: HouseMemberBrief[];
}

export interface LeaderboardPayload {
  eventId: string;
  mode: 'INDIVIDUAL' | 'HOUSE' | string;
  updatedAt: string;
  lastQuestionInstanceId?: string | null;
  individual: IndividualRankEntry[];
  houses: HouseRankEntry[];
  winningHouse: HouseRankEntry | null;
  champion: IndividualRankEntry | null;
}

export interface RoomState {
  roomCode: string;
  eventId: string;
  title: string;
  subtitle: string;
  mode: 'INDIVIDUAL' | 'HOUSE' | string;
  status: 'DRAFT' | 'LOBBY_OPEN' | 'LIVE' | 'PAUSED' | 'FINISHED' | string;
  registrationOpen: boolean;
  isLocked: boolean;
  leaderboardShown: boolean;
  currentIndex: number;
  totalQuestions: number;
  remainingMsPause: number | null;
  participantCount: number;
  connectedCount: number;
  serverNow: string;
  activeQuestion: ActiveQuestion | null;
  answerCount: number;
  mySubmission: MySubmission | null;
  revealedResult: RevealResult | null;
  participant: ParticipantInfo | null;
  houses?: HouseInfo[];
  houseMessages?: HouseChatMessage[];
  leaderboard?: LeaderboardPayload | null;
}

export interface AdminUser {
  id: string;
  email: string;
  name: string;
  role: string;
}
