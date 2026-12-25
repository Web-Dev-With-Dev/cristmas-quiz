import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { connectDB, disconnectDB } from './config/db';
import {
  AdminModel,
  EventLogModel,
  EventModel,
  HouseModel,
  QuestionModel,
  QuizRoundModel,
  RoomModel,
  toId,
} from './models';

const QUESTIONS = [
  // Round 1: Harry Potter Trivia (10)
  {
    round: 1,
    type: 'SINGLE_CHOICE',
    prompt: 'What magical gift does Harry receive from Dumbledore during his very first Christmas at Hogwarts?',
    explanation: 'Dumbledore returned James Potter’s Invisibility Cloak to Harry anonymously for Christmas.',
    category: 'Harry Potter',
    difficulty: 'EASY',
    timerSeconds: 45,
    maxMarks: 100,
    options: [
      { label: 'A', text: 'The Marauder’s Map', isCorrect: false },
      { label: 'B', text: 'His father’s Invisibility Cloak', isCorrect: true },
      { label: 'C', text: 'A Nimbus 2000 broomstick', isCorrect: false },
      { label: 'D', text: 'A snowy owl named Hedwig', isCorrect: false },
    ],
  },
  {
    round: 1,
    type: 'SINGLE_CHOICE',
    prompt: 'How many Christmas trees traditionally decorate the Great Hall during the Yule holidays at Hogwarts?',
    explanation: 'Twelve towering frosted Christmas trees decorate the Great Hall.',
    category: 'Harry Potter',
    difficulty: 'MEDIUM',
    timerSeconds: 45,
    maxMarks: 100,
    options: [
      { label: 'A', text: 'Four', isCorrect: false },
      { label: 'B', text: 'Seven', isCorrect: false },
      { label: 'C', text: 'Twelve', isCorrect: true },
      { label: 'D', text: 'Twenty-four', isCorrect: false },
    ],
  },
  {
    round: 1,
    type: 'SINGLE_CHOICE',
    prompt: 'Which spell did Hermione famously use to repair Harry’s broken glasses?',
    explanation: 'Oculus Reparo mends broken eyeglasses.',
    category: 'Harry Potter',
    difficulty: 'EASY',
    timerSeconds: 45,
    maxMarks: 100,
    options: [
      { label: 'A', text: 'Lumos Maxima', isCorrect: false },
      { label: 'B', text: 'Oculus Reparo', isCorrect: true },
      { label: 'C', text: 'Wingardium Leviosa', isCorrect: false },
      { label: 'D', text: 'Alohomora', isCorrect: false },
    ],
  },
  {
    round: 1,
    type: 'SINGLE_CHOICE',
    prompt: 'What is the name of the village near Hogwarts that students visit from their third year onward?',
    explanation: 'Hogsmeade is the only all-wizarding village in Britain.',
    category: 'Harry Potter',
    difficulty: 'EASY',
    timerSeconds: 45,
    maxMarks: 100,
    options: [
      { label: 'A', text: 'Godric’s Hollow', isCorrect: false },
      { label: 'B', text: 'Ottery St Catchpole', isCorrect: false },
      { label: 'C', text: 'Hogsmeade', isCorrect: true },
      { label: 'D', text: 'Little Hangleton', isCorrect: false },
    ],
  },
  {
    round: 1,
    type: 'TRUE_FALSE',
    prompt: 'In the Harry Potter series, the Goblet of Fire selected Cedric Diggory as the Hogwarts champion.',
    explanation: 'True! Cedric Diggory of Hufflepuff was chosen as the official Hogwarts champion.',
    category: 'Harry Potter',
    difficulty: 'EASY',
    timerSeconds: 45,
    maxMarks: 100,
    options: [
      { label: 'A', text: 'True', isCorrect: true },
      { label: 'B', text: 'False', isCorrect: false },
    ],
  },
  {
    round: 1,
    type: 'SINGLE_CHOICE',
    prompt: 'What creature guards the deepest vaults beneath Gringotts Wizarding Bank?',
    explanation: 'Dragons guard the highest-security vaults beneath Gringotts.',
    category: 'Harry Potter',
    difficulty: 'MEDIUM',
    timerSeconds: 45,
    maxMarks: 100,
    options: [
      { label: 'A', text: 'Basilisks', isCorrect: false },
      { label: 'B', text: 'Dementors', isCorrect: false },
      { label: 'C', text: 'Dragons', isCorrect: true },
      { label: 'D', text: 'Hippogriffs', isCorrect: false },
    ],
  },
  {
    round: 1,
    type: 'SINGLE_CHOICE',
    prompt: 'Which Hogwarts founder is associated with the Ravenclaw Diadem?',
    explanation: 'Rowena Ravenclaw’s lost diadem enhanced the wisdom of the wearer.',
    category: 'Harry Potter',
    difficulty: 'EASY',
    timerSeconds: 45,
    maxMarks: 100,
    options: [
      { label: 'A', text: 'Helga Hufflepuff', isCorrect: false },
      { label: 'B', text: 'Rowena Ravenclaw', isCorrect: true },
      { label: 'C', text: 'Salazar Slytherin', isCorrect: false },
      { label: 'D', text: 'Godric Gryffindor', isCorrect: false },
    ],
  },
  {
    round: 1,
    type: 'SINGLE_CHOICE',
    prompt: 'What do Fred and George Weasley bewitch to follow Professor Quirrell around during Harry’s first winter?',
    explanation: 'They enchanted snowballs to bounce off Quirrell’s turban.',
    category: 'Harry Potter',
    difficulty: 'MEDIUM',
    timerSeconds: 45,
    maxMarks: 100,
    options: [
      { label: 'A', text: 'Paper airplanes', isCorrect: false },
      { label: 'B', text: 'Enchanted snowballs', isCorrect: true },
      { label: 'C', text: 'Chocolate Frogs', isCorrect: false },
      { label: 'D', text: 'Singing baubles', isCorrect: false },
    ],
  },
  {
    round: 1,
    type: 'SINGLE_CHOICE',
    prompt: 'Who is the house-elf freed by Harry with a sock in Chamber of Secrets?',
    explanation: 'Dobby was freed when Lucius Malfoy accidentally handed him Harry’s sock inside Tom Riddle’s diary.',
    category: 'Harry Potter',
    difficulty: 'EASY',
    timerSeconds: 45,
    maxMarks: 100,
    options: [
      { label: 'A', text: 'Kreacher', isCorrect: false },
      { label: 'B', text: 'Winky', isCorrect: false },
      { label: 'C', text: 'Dobby', isCorrect: true },
      { label: 'D', text: 'Hokey', isCorrect: false },
    ],
  },
  {
    round: 1,
    type: 'SINGLE_CHOICE',
    prompt: 'In Prisoner of Azkaban, what phrase unlocks the Marauder’s Map?',
    explanation: 'Speaking "I solemnly swear that I am up to no good" reveals the map.',
    category: 'Harry Potter',
    difficulty: 'EASY',
    timerSeconds: 45,
    maxMarks: 100,
    options: [
      { label: 'A', text: 'Mischief managed', isCorrect: false },
      { label: 'B', text: 'Reveal thy secrets', isCorrect: false },
      { label: 'C', text: 'I solemnly swear that I am up to no good', isCorrect: true },
      { label: 'D', text: 'Open Sesame, Moony', isCorrect: false },
    ],
  },

  // Round 2: Technology & CS (10)
  {
    round: 2,
    type: 'SINGLE_CHOICE',
    prompt: 'What is the worst-case time complexity of searching for an element in a balanced Binary Search Tree (BST)?',
    explanation: 'A balanced BST has height O(log n), giving O(log n) worst-case lookup.',
    category: 'Algorithms',
    difficulty: 'EASY',
    timerSeconds: 45,
    maxMarks: 100,
    options: [
      { label: 'A', text: 'O(1)', isCorrect: false },
      { label: 'B', text: 'O(log n)', isCorrect: true },
      { label: 'C', text: 'O(n)', isCorrect: false },
      { label: 'D', text: 'O(n log n)', isCorrect: false },
    ],
  },
  {
    round: 2,
    type: 'CODE',
    prompt: 'What will the following JavaScript snippet log to the console?',
    codeSnippet: `const houses = ['G', 'S', 'H', 'R'];
const result = houses.filter((_, i) => i % 2 === 0).map(h => h.toLowerCase()).join('-');
console.log(result);`,
    explanation: 'Even indices 0 and 2 are "G" and "H", lowercased and joined with "-" yields "g-h".',
    category: 'JavaScript',
    difficulty: 'EASY',
    timerSeconds: 45,
    maxMarks: 100,
    options: [
      { label: 'A', text: 's-r', isCorrect: false },
      { label: 'B', text: 'g-h', isCorrect: true },
      { label: 'C', text: 'g-s-h-r', isCorrect: false },
      { label: 'D', text: 'G-H', isCorrect: false },
    ],
  },
  {
    round: 2,
    type: 'SINGLE_CHOICE',
    prompt: 'Which HTTP status code indicates a duplicate/conflict with the current state of the server?',
    explanation: 'HTTP 409 Conflict signals a unique constraint or duplicate submission conflict.',
    category: 'Web & APIs',
    difficulty: 'MEDIUM',
    timerSeconds: 45,
    maxMarks: 100,
    options: [
      { label: 'A', text: '401 Unauthorized', isCorrect: false },
      { label: 'B', text: '403 Forbidden', isCorrect: false },
      { label: 'C', text: '409 Conflict', isCorrect: true },
      { label: 'D', text: '502 Bad Gateway', isCorrect: false },
    ],
  },
  {
    round: 2,
    type: 'SINGLE_CHOICE',
    prompt: 'In MongoDB, which error code is thrown when a document violates a UNIQUE index?',
    explanation: 'MongoDB returns error code 11000 for duplicate key errors.',
    category: 'Databases',
    difficulty: 'MEDIUM',
    timerSeconds: 45,
    maxMarks: 100,
    options: [
      { label: 'A', text: '404', isCorrect: false },
      { label: 'B', text: '11000', isCorrect: true },
      { label: 'C', text: '5001', isCorrect: false },
      { label: 'D', text: '23505', isCorrect: false },
    ],
  },
  {
    round: 2,
    type: 'SINGLE_CHOICE',
    prompt: 'Why is Redis commonly paired with Socket.IO across multiple Node.js instances?',
    explanation: 'The Redis Adapter broadcasts Socket.IO events across all server nodes via pub/sub.',
    category: 'Distributed Systems',
    difficulty: 'MEDIUM',
    timerSeconds: 45,
    maxMarks: 100,
    options: [
      { label: 'A', text: 'To replace HTTPS', isCorrect: false },
      { label: 'B', text: 'To sync pub/sub broadcasts across nodes', isCorrect: true },
      { label: 'C', text: 'To compile TypeScript', isCorrect: false },
      { label: 'D', text: 'To disable WebSockets', isCorrect: false },
    ],
  },
  {
    round: 2,
    type: 'CODE',
    prompt: 'What is the output of this Python expression?',
    codeSnippet: `scores = [100, 200, 300]
print(sum(scores) // len(scores))`,
    explanation: '600 // 3 evaluates to integer 200.',
    category: 'Python',
    difficulty: 'EASY',
    timerSeconds: 45,
    maxMarks: 100,
    options: [
      { label: 'A', text: '200.0', isCorrect: false },
      { label: 'B', text: '200', isCorrect: true },
      { label: 'C', text: '300', isCorrect: false },
      { label: 'D', text: '150', isCorrect: false },
    ],
  },
  {
    round: 2,
    type: 'SINGLE_CHOICE',
    prompt: 'What does GDGoC stand for?',
    explanation: 'GDGoC stands for Google Developer Groups on Campus.',
    category: 'Community',
    difficulty: 'EASY',
    timerSeconds: 45,
    maxMarks: 100,
    options: [
      { label: 'A', text: 'Google Data Guild of Coders', isCorrect: false },
      { label: 'B', text: 'Google Developer Groups on Campus', isCorrect: true },
      { label: 'C', text: 'Global Developer Governance Council', isCorrect: false },
      { label: 'D', text: 'Google DevOps Group on Cloud', isCorrect: false },
    ],
  },
  {
    round: 2,
    type: 'SINGLE_CHOICE',
    prompt: 'Which data structure strictly follows LIFO (Last-In, First-Out)?',
    explanation: 'A Stack pushes and pops from the same top end.',
    category: 'Data Structures',
    difficulty: 'EASY',
    timerSeconds: 45,
    maxMarks: 100,
    options: [
      { label: 'A', text: 'Queue', isCorrect: false },
      { label: 'B', text: 'Stack', isCorrect: true },
      { label: 'C', text: 'Hash Map', isCorrect: false },
      { label: 'D', text: 'Min-Heap', isCorrect: false },
    ],
  },
  {
    round: 2,
    type: 'TRUE_FALSE',
    prompt: 'An idempotent operation produces the same final state even if sent multiple times.',
    explanation: 'True! Idempotency prevents double-scoring on network retries.',
    category: 'System Design',
    difficulty: 'EASY',
    timerSeconds: 45,
    maxMarks: 100,
    options: [
      { label: 'A', text: 'True', isCorrect: true },
      { label: 'B', text: 'False', isCorrect: false },
    ],
  },
  {
    round: 2,
    type: 'SINGLE_CHOICE',
    prompt: 'Which MongoDB operator atomically increments a numeric field?',
    explanation: 'The $inc operator atomically updates a numeric field without read-modify-write races.',
    category: 'Databases',
    difficulty: 'EASY',
    timerSeconds: 45,
    maxMarks: 100,
    options: [
      { label: 'A', text: '$add', isCorrect: false },
      { label: 'B', text: '$inc', isCorrect: true },
      { label: 'C', text: '$push', isCorrect: false },
      { label: 'D', text: '$plus', isCorrect: false },
    ],
  },

  // Round 3: Christmas & Magical Logic (10)
  {
    round: 3,
    type: 'SINGLE_CHOICE',
    prompt: 'If 8 out of 10 Gryffindor members answer correctly, how many normalized house points does Gryffindor earn?',
    explanation: '(8 / 10) × 100 = 80 normalized house points!',
    category: 'Magical Logic',
    difficulty: 'EASY',
    timerSeconds: 45,
    maxMarks: 100,
    options: [
      { label: 'A', text: '8 points', isCorrect: false },
      { label: 'B', text: '80 points', isCorrect: true },
      { label: 'C', text: '100 points', isCorrect: false },
      { label: 'D', text: '800 points', isCorrect: false },
    ],
  },
  {
    round: 3,
    type: 'SINGLE_CHOICE',
    prompt: 'In "The Twelve Days of Christmas", how many total gifts are given across all 12 days?',
    explanation: 'Sum of triangular numbers 1 + 3 + 6 + ... + 78 = 364 gifts.',
    category: 'Christmas',
    difficulty: 'HARD',
    timerSeconds: 45,
    maxMarks: 100,
    options: [
      { label: 'A', text: '78', isCorrect: false },
      { label: 'B', text: '144', isCorrect: false },
      { label: 'C', text: '364', isCorrect: true },
      { label: 'D', text: '365', isCorrect: false },
    ],
  },
  {
    round: 3,
    type: 'SINGLE_CHOICE',
    prompt: 'Which red-and-green festive plant is featured on the GDGoC LDCE crest?',
    explanation: 'Holly leaves and red berries adorn the GDGoC LDCE shield.',
    category: 'Christmas',
    difficulty: 'EASY',
    timerSeconds: 45,
    maxMarks: 100,
    options: [
      { label: 'A', text: 'Holly', isCorrect: true },
      { label: 'B', text: 'Lavender', isCorrect: false },
      { label: 'C', text: 'Mandrake', isCorrect: false },
      { label: 'D', text: 'Gillyweed', isCorrect: false },
    ],
  },
  {
    round: 3,
    type: 'SINGLE_CHOICE',
    prompt: 'Three gift boxes are labeled Gold, Silver, and Mixed—ALL labels are wrong. One draw from which box reveals all three?',
    explanation: 'Pick from "Mixed": it cannot be mixed, uniquely identifying the other two boxes.',
    category: 'Logic Puzzle',
    difficulty: 'MEDIUM',
    timerSeconds: 45,
    maxMarks: 100,
    options: [
      { label: 'A', text: 'Gold', isCorrect: false },
      { label: 'B', text: 'Silver', isCorrect: false },
      { label: 'C', text: 'Mixed', isCorrect: true },
      { label: 'D', text: 'Impossible', isCorrect: false },
    ],
  },
  {
    round: 3,
    type: 'TRUE_FALSE',
    prompt: 'In balanced sorting across 4 houses, |max(houseSize) - min(houseSize)| never exceeds 1.',
    explanation: 'True! Assigning each new wizard to a smallest house maintains balance.',
    category: 'Magical Logic',
    difficulty: 'EASY',
    timerSeconds: 45,
    maxMarks: 100,
    options: [
      { label: 'A', text: 'True', isCorrect: true },
      { label: 'B', text: 'False', isCorrect: false },
    ],
  },
  {
    round: 3,
    type: 'SINGLE_CHOICE',
    prompt: 'Complete the sequence: 2, 6, 12, 20, 30, __ ?',
    explanation: 'Pronic numbers n(n+1): 6 × 7 = 42.',
    category: 'Logic Puzzle',
    difficulty: 'MEDIUM',
    timerSeconds: 45,
    maxMarks: 100,
    options: [
      { label: 'A', text: '36', isCorrect: false },
      { label: 'B', text: '40', isCorrect: false },
      { label: 'C', text: '42', isCorrect: true },
      { label: 'D', text: '48', isCorrect: false },
    ],
  },
  {
    round: 3,
    type: 'SINGLE_CHOICE',
    prompt: 'How many reindeer pull Santa’s sleigh including Rudolph?',
    explanation: '8 classic reindeer + Rudolph = 9 reindeer.',
    category: 'Christmas',
    difficulty: 'EASY',
    timerSeconds: 45,
    maxMarks: 100,
    options: [
      { label: 'A', text: '7', isCorrect: false },
      { label: 'B', text: '8', isCorrect: false },
      { label: 'C', text: '9', isCorrect: true },
      { label: 'D', text: '12', isCorrect: false },
    ],
  },
  {
    round: 3,
    type: 'SINGLE_CHOICE',
    prompt: 'What is the motto on the GDGoC LDCE crest ribbon?',
    explanation: 'The scroll beneath the crest reads: Build • Learn • Create.',
    category: 'Community',
    difficulty: 'EASY',
    timerSeconds: 45,
    maxMarks: 100,
    options: [
      { label: 'A', text: 'Code • Ship • Scale', isCorrect: false },
      { label: 'B', text: 'Build • Learn • Create', isCorrect: true },
      { label: 'C', text: 'Dream • Spell • Win', isCorrect: false },
      { label: 'D', text: 'Learn • Lead • Launch', isCorrect: false },
    ],
  },
  {
    round: 3,
    type: 'SINGLE_CHOICE',
    prompt: 'A clock tower strikes 6 times in 5 seconds. How many seconds does it take to strike 12 times?',
    explanation: '6 strikes = 5 intervals (1s each). 12 strikes = 11 intervals = 11 seconds.',
    category: 'Logic Puzzle',
    difficulty: 'MEDIUM',
    timerSeconds: 45,
    maxMarks: 100,
    options: [
      { label: 'A', text: '10 seconds', isCorrect: false },
      { label: 'B', text: '11 seconds', isCorrect: true },
      { label: 'C', text: '12 seconds', isCorrect: false },
      { label: 'D', text: '15 seconds', isCorrect: false },
    ],
  },
  {
    round: 3,
    type: 'SINGLE_CHOICE',
    prompt: 'Which warm spiced holiday drink is often compared to Hogwarts Butterbeer?',
    explanation: 'Mulled cider is a classic warm spiced Christmas drink.',
    category: 'Christmas',
    difficulty: 'EASY',
    timerSeconds: 45,
    maxMarks: 100,
    options: [
      { label: 'A', text: 'Mulled cider', isCorrect: true },
      { label: 'B', text: 'Iced matcha', isCorrect: false },
      { label: 'C', text: 'Lemonade', isCorrect: false },
      { label: 'D', text: 'Cold brew tonic', isCorrect: false },
    ],
  },
];

async function main() {
  await connectDB();

  const adminEmail = (process.env.ADMIN_EMAIL || 'host@gdgocldce.org').toLowerCase().trim();
  const adminPassword = process.env.ADMIN_PASSWORD || 'Hogwarts@2026!';
  const adminName = process.env.ADMIN_NAME || 'Headmaster GDGoC LDCE';
  const passwordHash = await bcrypt.hash(adminPassword, 12);

  const admin = await AdminModel.findOneAndUpdate(
    { email: adminEmail },
    { $set: { name: adminName, passwordHash, role: 'HOST' } },
    { upsert: true, new: true },
  );

  console.log(`Seeded admin: ${admin.email}`);

  const existingRoom = await RoomModel.findOne({ code: 'GDG26X' }).lean<any>();
  if (existingRoom) {
    console.log(`Default room GDG26X already exists (eventId: ${existingRoom.eventId}). Skipping duplicate seed.`);
    await disconnectDB();
    return;
  }

  const event = await EventModel.create({
    title: 'GDGoC LDCE — Christmas × Hogwarts',
    subtitle: 'The Battle of Four Houses',
    description: 'An enchanting evening of House battles, trivia, and computer science wizardry — 25 December 2026 at 8:00 PM IST.',
    mode: 'HOUSE',
    status: 'LOBBY_OPEN',
    correctPoints: 100,
    negativeMarking: false,
    negativePoints: 0,
    speedBonusEnabled: false,
    speedBonusMax: 50,
    defaultTimerSec: 45,
    registrationOpen: true,
    leaderboardShown: false,
    adminId: toId(admin),
  });
  const eventId = toId(event);

  await RoomModel.create({ code: 'GDG26X', eventId, isLocked: false, currentIndex: -1 });

  await HouseModel.insertMany([
    { eventId, slug: 'GRYFFINDOR', name: 'Gryffindor', primaryColor: '#8B151B', secondaryColor: '#D4AF37', crestIcon: 'lion' },
    { eventId, slug: 'SLYTHERIN', name: 'Slytherin', primaryColor: '#123D2B', secondaryColor: '#C0C5CE', crestIcon: 'snake' },
    { eventId, slug: 'HUFFLEPUFF', name: 'Hufflepuff', primaryColor: '#D4AF37', secondaryColor: '#321A12', crestIcon: 'badger' },
    { eventId, slug: 'RAVENCLAW', name: 'Ravenclaw', primaryColor: '#152E48', secondaryColor: '#B87333', crestIcon: 'eagle' },
  ]);

  const rounds = await QuizRoundModel.insertMany([
    { eventId, orderIndex: 1, title: 'Round 1: Harry Potter Trivia', description: 'Hogwarts, spells, and festive wizarding lore.' },
    { eventId, orderIndex: 2, title: 'Round 2: Technology & Computer Science', description: 'Algorithms, MongoDB, distributed systems, and code snippets.' },
    { eventId, orderIndex: 3, title: 'Round 3: Christmas & Magical Logic', description: 'Holiday cheer and brain teasers of the Great Hall.' },
  ]);

  const roundMap = new Map<number, string>();
  for (const r of rounds) roundMap.set(r.orderIndex, toId(r));

  await QuestionModel.insertMany(
    QUESTIONS.map((q, idx) => ({
      eventId,
      roundId: roundMap.get(q.round) ?? null,
      type: q.type,
      prompt: q.prompt,
      codeSnippet: q.codeSnippet || null,
      explanation: q.explanation,
      category: q.category,
      difficulty: q.difficulty,
      timerSeconds: q.timerSeconds,
      maxMarks: q.maxMarks,
      orderIndex: idx,
      isSelected: true,
      options: q.options.map((o, i) => ({ ...o, orderIndex: i })),
    })),
  );

  await EventLogModel.create({
    eventId,
    actorType: 'SYSTEM',
    action: 'EVENT_SEEDED',
    metaJson: { roomCode: 'GDG26X', questionCount: QUESTIONS.length },
  });

  console.log(`Seeded MongoDB event "${event.title}" with room code GDG26X and ${QUESTIONS.length} questions.`);
  await disconnectDB();
}

main().catch(async (err) => {
  console.error('Seed failed:', err);
  await disconnectDB().catch(() => {});
  process.exit(1);
});
