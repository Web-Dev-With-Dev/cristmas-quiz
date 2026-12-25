import mongoose, { Model, Schema, Types } from 'mongoose';

function getModel(name: string, schema: Schema): Model<any> {
  return (mongoose.models[name] as Model<any>) || mongoose.model<any>(name, schema);
}

export type QuizMode = 'INDIVIDUAL' | 'HOUSE';
export type EventStatus = 'DRAFT' | 'LOBBY_OPEN' | 'LIVE' | 'PAUSED' | 'FINISHED';
export type QuestionType = 'SINGLE_CHOICE' | 'MULTIPLE_SELECT' | 'TRUE_FALSE' | 'TEXT' | 'CODE' | 'IMAGE';
export type Difficulty = 'EASY' | 'MEDIUM' | 'HARD';
export type QuestionInstanceStatus = 'ACTIVE' | 'CLOSED' | 'REVEALED';
export type HouseSlug = 'GRYFFINDOR' | 'SLYTHERIN' | 'HUFFLEPUFF' | 'RAVENCLAW';

// Helper to expose string `id` alongside `_id` on JSON serialization
const jsonOpts = {
  virtuals: true,
  versionKey: false,
  transform: (_doc: any, ret: any) => {
    ret.id = String(ret._id);
    return ret;
  },
};

// ---------------- Admin ----------------
const AdminSchema = new Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    name: { type: String, required: true },
    passwordHash: { type: String, required: true },
    role: { type: String, default: 'HOST' },
  },
  { timestamps: true, toJSON: jsonOpts, toObject: jsonOpts },
);
export const AdminModel = getModel('Admin', AdminSchema);

// ---------------- Event ----------------
const EventSchema = new Schema(
  {
    title: { type: String, required: true },
    subtitle: { type: String, default: 'The Battle of Four Houses' },
    description: { type: String, default: null },
    mode: { type: String, enum: ['INDIVIDUAL', 'HOUSE'], default: 'HOUSE' },
    status: { type: String, enum: ['DRAFT', 'LOBBY_OPEN', 'LIVE', 'PAUSED', 'FINISHED'], default: 'LOBBY_OPEN' },
    correctPoints: { type: Number, default: 100 },
    negativeMarking: { type: Boolean, default: false },
    negativePoints: { type: Number, default: 0 },
    speedBonusEnabled: { type: Boolean, default: false },
    speedBonusMax: { type: Number, default: 50 },
    defaultTimerSec: { type: Number, default: 45 },
    registrationOpen: { type: Boolean, default: true },
    leaderboardShown: { type: Boolean, default: false },
    adminId: { type: String, required: true, index: true },
  },
  { timestamps: true, toJSON: jsonOpts, toObject: jsonOpts },
);
export const EventModel = getModel('Event', EventSchema);

// ---------------- Room ----------------
const RoomSchema = new Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    eventId: { type: String, required: true, unique: true },
    isLocked: { type: Boolean, default: false },
    currentIndex: { type: Number, default: -1 },
    activeInstanceId: { type: String, default: null },
    pausedAt: { type: Date, default: null },
    remainingMsPause: { type: Number, default: null },
  },
  { timestamps: true, toJSON: jsonOpts, toObject: jsonOpts },
);
export const RoomModel = getModel('Room', RoomSchema);

// ---------------- House ----------------
const HouseSchema = new Schema(
  {
    eventId: { type: String, required: true, index: true },
    slug: { type: String, enum: ['GRYFFINDOR', 'SLYTHERIN', 'HUFFLEPUFF', 'RAVENCLAW'], required: true },
    name: { type: String, required: true },
    primaryColor: { type: String, required: true },
    secondaryColor: { type: String, required: true },
    crestIcon: { type: String, default: 'shield' },
  },
  { timestamps: true, toJSON: jsonOpts, toObject: jsonOpts },
);
HouseSchema.index({ eventId: 1, slug: 1 }, { unique: true });
export const HouseModel = getModel('House', HouseSchema);

// ---------------- Participant ----------------
const ParticipantSchema = new Schema(
  {
    eventId: { type: String, required: true },
    houseId: { type: String, default: null },
    displayName: { type: String, required: true },
    normalizedName: { type: String, required: true },
    isReady: { type: Boolean, default: false },
    isConnected: { type: Boolean, default: false },
    isRemoved: { type: Boolean, default: false },
    totalScore: { type: Number, default: 0 },
    correctCount: { type: Number, default: 0 },
    lastSeenAt: { type: Date, default: Date.now },
    joinedAt: { type: Date, default: Date.now },
  },
  { timestamps: true, toJSON: jsonOpts, toObject: jsonOpts },
);
ParticipantSchema.index({ eventId: 1, isRemoved: 1 });
ParticipantSchema.index({ eventId: 1, houseId: 1 });
ParticipantSchema.index({ eventId: 1, totalScore: -1 });
ParticipantSchema.index({ eventId: 1, normalizedName: 1 });
export const ParticipantModel = getModel('Participant', ParticipantSchema);

// ---------------- ParticipantSession ----------------
const ParticipantSessionSchema = new Schema(
  {
    participantId: { type: String, required: true, index: true },
    tokenHash: { type: String, required: true, unique: true },
    deviceHint: { type: String, default: null },
    activeTabId: { type: String, default: null },
    isActive: { type: Boolean, default: true },
    expiresAt: { type: Date, required: true, index: true },
    lastUsedAt: { type: Date, default: Date.now },
  },
  { timestamps: true, toJSON: jsonOpts, toObject: jsonOpts },
);
export const ParticipantSessionModel = getModel('ParticipantSession', ParticipantSessionSchema);

// ---------------- QuizRound ----------------
const QuizRoundSchema = new Schema(
  {
    eventId: { type: String, required: true },
    title: { type: String, required: true },
    description: { type: String, default: null },
    orderIndex: { type: Number, required: true },
  },
  { timestamps: true, toJSON: jsonOpts, toObject: jsonOpts },
);
QuizRoundSchema.index({ eventId: 1, orderIndex: 1 });
export const QuizRoundModel = getModel('QuizRound', QuizRoundSchema);

// ---------------- Question (with embedded options) ----------------
const QuestionOptionSubSchema = new Schema(
  {
    label: { type: String, required: true },
    text: { type: String, required: true },
    isCorrect: { type: Boolean, default: false },
    orderIndex: { type: Number, default: 0 },
  },
  { _id: true, toJSON: jsonOpts, toObject: jsonOpts },
);

const QuestionSchema = new Schema(
  {
    eventId: { type: String, required: true },
    roundId: { type: String, default: null },
    type: {
      type: String,
      enum: ['SINGLE_CHOICE', 'MULTIPLE_SELECT', 'TRUE_FALSE', 'TEXT', 'CODE', 'IMAGE'],
      default: 'SINGLE_CHOICE',
    },
    prompt: { type: String, required: true },
    codeSnippet: { type: String, default: null },
    imageUrl: { type: String, default: null },
    explanation: { type: String, default: null },
    category: { type: String, default: 'General' },
    difficulty: { type: String, enum: ['EASY', 'MEDIUM', 'HARD'], default: 'MEDIUM' },
    timerSeconds: { type: Number, default: 45 },
    maxMarks: { type: Number, default: 100 },
    correctAnswerText: { type: String, default: null },
    isTieBreaker: { type: Boolean, default: false },
    orderIndex: { type: Number, default: 0 },
    isSelected: { type: Boolean, default: true },
    options: { type: [QuestionOptionSubSchema], default: [] },
  },
  { timestamps: true, toJSON: jsonOpts, toObject: jsonOpts },
);
QuestionSchema.index({ eventId: 1, orderIndex: 1 });
export const QuestionModel = getModel('Question', QuestionSchema);

// ---------------- QuestionInstance ----------------
const QuestionInstanceSchema = new Schema(
  {
    eventId: { type: String, required: true },
    questionId: { type: String, required: true },
    orderIndex: { type: Number, required: true },
    status: { type: String, enum: ['ACTIVE', 'CLOSED', 'REVEALED'], default: 'ACTIVE' },
    startedAt: { type: Date, required: true },
    deadlineAt: { type: Date, required: true },
    closedAt: { type: Date, default: null },
    revealedAt: { type: Date, default: null },
    eligibleCounts: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: true, toJSON: jsonOpts, toObject: jsonOpts },
);
QuestionInstanceSchema.index({ eventId: 1, orderIndex: 1 });
QuestionInstanceSchema.index({ eventId: 1, status: 1 });
export const QuestionInstanceModel = getModel('QuestionInstance', QuestionInstanceSchema);

// ---------------- Answer (Atomic uniqueness per participant/question) ----------------
const AnswerSchema = new Schema(
  {
    eventId: { type: String, required: true },
    questionInstanceId: { type: String, required: true, index: true },
    participantId: { type: String, required: true, index: true },
    selectedOptionIds: { type: [String], default: [] },
    answerText: { type: String, default: null },
    isCorrect: { type: Boolean, default: false },
    awardedPoints: { type: Number, default: 0 },
    responseTimeMs: { type: Number, required: true },
    submittedAt: { type: Date, default: Date.now },
  },
  { timestamps: true, toJSON: jsonOpts, toObject: jsonOpts },
);
AnswerSchema.index({ eventId: 1, questionInstanceId: 1, participantId: 1 }, { unique: true });
export const AnswerModel = getModel('Answer', AnswerSchema);

// ---------------- ScoreLedger (Idempotent ledger) ----------------
const ScoreLedgerSchema = new Schema(
  {
    eventId: { type: String, required: true },
    questionInstanceId: { type: String, required: true },
    participantId: { type: String, required: true },
    answerId: { type: String, unique: true, sparse: true },
    houseId: { type: String, default: null },
    pointsDelta: { type: Number, required: true },
    reason: { type: String, required: true },
  },
  { timestamps: true, toJSON: jsonOpts, toObject: jsonOpts },
);
ScoreLedgerSchema.index({ eventId: 1, questionInstanceId: 1, participantId: 1 }, { unique: true });
ScoreLedgerSchema.index({ eventId: 1, houseId: 1 });
export const ScoreLedgerModel = getModel('ScoreLedger', ScoreLedgerSchema);

// ---------------- HouseMessage (Private real-time house chat) ----------------
const HouseMessageSchema = new Schema(
  {
    eventId: { type: String, required: true },
    houseId: { type: String, required: true },
    participantId: { type: String, required: true },
    senderName: { type: String, required: true },
    content: { type: String, required: true, maxlength: 500 },
    reactions: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: true, toJSON: jsonOpts, toObject: jsonOpts },
);
HouseMessageSchema.index({ eventId: 1, houseId: 1, createdAt: 1 });
export const HouseMessageModel = getModel('HouseMessage', HouseMessageSchema);

// ---------------- EventLog ----------------
const EventLogSchema = new Schema(
  {
    eventId: { type: String, required: true },
    actorType: { type: String, required: true },
    actorId: { type: String, default: null },
    action: { type: String, required: true },
    metaJson: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: true, toJSON: jsonOpts, toObject: jsonOpts },
);
EventLogSchema.index({ eventId: 1, createdAt: -1 });
export const EventLogModel = getModel('EventLog', EventLogSchema);

// ---------------- UploadedAsset (Question images stored in MongoDB) ----------------
const UploadedAssetSchema = new Schema(
  {
    mimeType: { type: String, required: true },
    data: { type: Buffer, required: true },
    sizeBytes: { type: Number, required: true },
    uploadedBy: { type: String, required: true },
  },
  { timestamps: true },
);
export const UploadedAssetModel = getModel('UploadedAsset', UploadedAssetSchema);

export function toId(val: string | Types.ObjectId | any): string {
  return String(val?._id ?? val?.id ?? val);
}
