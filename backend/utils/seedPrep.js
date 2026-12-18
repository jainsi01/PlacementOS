import { connectDB, disconnectDB } from '../config/db.js';
import { PrepModule, Quiz } from '../models/index.js';

const SEED_PREP_MODULES = [
  {
    category: 'os',
    topicName: 'Operating Systems Fundamentals',
    order: 1,
    subtopics: [
      'Process vs Thread & Context Switching',
      'CPU Scheduling Algorithms (FCFS, SJF, RR)',
      'Deadlocks & Banker Algorithm',
      'Semaphores, Mutex & Producer-Consumer',
      'Virtual Memory, Paging & TLB',
      'Page Replacement (LRU, Optimal, FIFO)',
    ],
  },
  {
    category: 'dbms',
    topicName: 'DBMS, Indexing & SQL Queries',
    order: 2,
    subtopics: [
      'ACID Properties & Transaction States',
      'Normalization (1NF, 2NF, 3NF, BCNF)',
      'B+ Trees & Clustered vs Non-Clustered Indexes',
      'SQL Joins, Group By & Window Functions',
      'Concurrency Control, Locks & MVCC',
      'Isolation Levels & Phantom Reads',
    ],
  },
  {
    category: 'cn',
    topicName: 'Computer Networks & Web Protocols',
    order: 3,
    subtopics: [
      'OSI & TCP/IP Layers Overview',
      'TCP 3-Way Handshake & Congestion Control',
      'HTTP/1.1 vs HTTP/2 vs HTTPS TLS Handshake',
      'DNS Resolution & CDN Caching',
      'Subnetting, CIDR & NAT',
    ],
  },
  {
    category: 'oops',
    topicName: 'Object-Oriented Design & SOLID',
    order: 4,
    subtopics: [
      'Encapsulation, Abstraction & Polymorphism',
      'Virtual Functions & Runtime Dispatch',
      'SOLID Principles with Real Examples',
      'Composition vs Inheritance Trade-offs',
      'Singleton, Factory & Strategy Patterns',
    ],
  },
  {
    category: 'quant',
    topicName: 'Quantitative Aptitude Core',
    order: 5,
    subtopics: [
      'Percentages, Profit & Loss',
      'Time, Speed & Distance',
      'Time & Work, Pipes & Cisterns',
      'Permutations, Combinations & Probability',
      'Ratios, Averages & Mixtures',
    ],
  },
  {
    category: 'logical',
    topicName: 'Logical Reasoning & Puzzles',
    order: 6,
    subtopics: [
      'Seating Arrangements & Circular Tables',
      'Syllogisms & Venn Diagrams',
      'Blood Relations & Direction Sense',
      'Data Sufficiency & Coding-Decoding',
    ],
  },
  {
    category: 'verbal',
    topicName: 'Verbal Ability & Reading Comprehension',
    order: 7,
    subtopics: [
      'Reading Comprehension Inference Drills',
      'Para Jumbles & Sentence Ordering',
      'Subject-Verb Agreement & Error Spotting',
      'Vocabulary & Contextual Synonyms',
    ],
  },
];

const SEED_QUIZZES = [
  {
    title: 'Operating Systems Placement Drill',
    category: 'os',
    difficulty: 'medium',
    durationSec: 300,
    isPublished: true,
    questions: [
      {
        prompt: 'Which scheduling algorithm can cause starvation for long CPU-burst processes?',
        options: ['Round Robin', 'First-Come, First-Served', 'Shortest Job First (SJF)', 'Multilevel Queue with aging'],
        correctIndex: 2,
        explanation: 'SJF prioritizes shorter jobs continuously, which can starve longer processes unless aging is applied.',
      },
      {
        prompt: 'Which of the following is NOT one of the four Coffman conditions for deadlock?',
        options: ['Mutual Exclusion', 'Preemption', 'Hold and Wait', 'Circular Wait'],
        correctIndex: 1,
        explanation: 'Deadlock requires No Preemption (resources cannot be forcibly taken away), not Preemption.',
      },
      {
        prompt: 'What is the primary purpose of a Translation Lookaside Buffer (TLB)?',
        options: [
          'Store disk swap blocks',
          'Cache recent virtual-to-physical page translations',
          'Track open file descriptors',
          'Schedule kernel threads across cores',
        ],
        correctIndex: 1,
        explanation: 'The TLB is a fast hardware cache for page table entries to speed up virtual address translation.',
      },
      {
        prompt: 'Thrashing in virtual memory systems occurs when:',
        options: [
          'CPU utilization reaches 100% due to compute tasks',
          'Processes spend more time paging than executing instructions',
          'Too many threads sleep on a mutex',
          'The L1 cache exceeds RAM size',
        ],
        correctIndex: 1,
        explanation: 'When working sets exceed physical frames, constant page faults collapse effective CPU progress.',
      },
    ],
  },
  {
    title: 'DBMS & SQL Query Mastery Quiz',
    category: 'dbms',
    difficulty: 'medium',
    durationSec: 300,
    isPublished: true,
    questions: [
      {
        prompt: 'Which normal form eliminates transitive functional dependencies of non-prime attributes on a candidate key?',
        options: ['1NF', '2NF', '3NF', 'Unnormalized'],
        correctIndex: 2,
        explanation: '3NF removes transitive dependencies where non-key attributes depend on other non-key attributes.',
      },
      {
        prompt: 'Which isolation level in SQL prevents dirty reads and non-repeatable reads, while possibly allowing phantom reads in standard definitions?',
        options: ['Read Uncommitted', 'Read Committed', 'Repeatable Read', 'Serializable'],
        correctIndex: 2,
        explanation: 'Repeatable Read locks/snapshots read rows so re-reads match, though newly inserted matching rows may appear as phantoms.',
      },
      {
        prompt: 'Why are B+ Trees preferred over Binary Search Trees for database disk indexing?',
        options: [
          'B+ Trees have high branching factor, minimizing disk I/O tree height',
          'B+ Trees do not support range queries',
          'B+ Trees store keys only in the root node',
          'B+ Trees require O(n) height for balanced inserts',
        ],
        correctIndex: 0,
        explanation: 'High fan-out keeps tree height shallow (3-4 levels for millions of rows) and linked leaves accelerate range scans.',
      },
      {
        prompt: 'In ACID properties, Durability guarantees that:',
        options: [
          'Transactions never read uncommitted changes',
          'Committed transaction effects persist even after a system crash',
          'Foreign key constraints stay valid before commit',
          'Concurrent transactions run strictly serially',
        ],
        correctIndex: 1,
        explanation: 'Durability ensures committed data survives power loss or crashes via write-ahead logging (WAL).',
      },
    ],
  },
  {
    title: 'Quantitative Aptitude Timed Sprint',
    category: 'quant',
    difficulty: 'easy',
    durationSec: 240,
    isPublished: true,
    questions: [
      {
        prompt: 'A train 150 m long passes a pole in 10 seconds. What is its speed in km/h?',
        options: ['45 km/h', '54 km/h', '60 km/h', '72 km/h'],
        correctIndex: 1,
        explanation: 'Speed = 150 / 10 = 15 m/s. Multiplying by 18/5 gives 54 km/h.',
      },
      {
        prompt: 'A can finish a task in 12 days and B in 18 days. Working together, how many days will they take?',
        options: ['6.5 days', '7.2 days', '8 days', '9 days'],
        correctIndex: 1,
        explanation: 'Combined rate = 1/12 + 1/18 = 5/36 per day, so total time = 36/5 = 7.2 days.',
      },
      {
        prompt: 'If a shopkeeper marks an item 25% above cost price and offers a 20% discount, what is the net profit or loss?',
        options: ['5% profit', '5% loss', 'No profit, no loss', '4% profit'],
        correctIndex: 2,
        explanation: '100 * 1.25 * 0.80 = 100, resulting in break-even (0%).',
      },
      {
        prompt: 'Two fair dice are thrown simultaneously. What is the probability of getting a sum of 9?',
        options: ['1/12', '1/9', '1/6', '5/36'],
        correctIndex: 1,
        explanation: 'Favorable pairs: (3,6), (4,5), (5,4), (6,3) = 4 out of 36 outcomes = 1/9.',
      },
    ],
  },
  {
    title: 'Logical Reasoning & Patterns Check',
    category: 'logical',
    difficulty: 'easy',
    durationSec: 240,
    isPublished: true,
    questions: [
      {
        prompt: 'Find the missing number in the series: 3, 7, 15, 31, 63, ?',
        options: ['95', '125', '127', '129'],
        correctIndex: 2,
        explanation: 'Each term follows 2n + 1: 63 * 2 + 1 = 127.',
      },
      {
        prompt: 'Pointing to a photograph, Rohan said, "He is the only son of my grandfather’s only daughter." Assuming Rohan has no siblings, who is in the photograph?',
        options: ['Rohan himself or his cousin', 'Rohan’s father', 'Rohan’s uncle', 'Rohan’s son'],
        correctIndex: 0,
        explanation: 'Grandfather’s only daughter is either Rohan’s mother or aunt, making her only son Rohan himself (if mother) or his cousin.',
      },
      {
        prompt: 'Five friends A, B, C, D, E sit in a row facing North. B is to the immediate right of A. D is at an extreme end and C sits between B and D. Who sits at the center?',
        options: ['A', 'B', 'C', 'E'],
        correctIndex: 1,
        explanation: 'One valid order from left to right is E - A - B - C - D, placing B in the center.',
      },
    ],
  },
];

async function seedPreparationData() {
  try {
    await connectDB();

    let moduleCreated = 0;
    let moduleUpdated = 0;

    for (const item of SEED_PREP_MODULES) {
      const existing = await PrepModule.findOne({
        category: item.category,
        topicName: item.topicName,
      });
      if (existing) {
        existing.subtopics = item.subtopics;
        existing.order = item.order;
        await existing.save();
        moduleUpdated += 1;
      } else {
        await PrepModule.create(item);
        moduleCreated += 1;
      }
    }

    let quizCreated = 0;
    let quizUpdated = 0;

    for (const quiz of SEED_QUIZZES) {
      const existingQuiz = await Quiz.findOne({
        title: quiz.title,
        category: quiz.category,
      });
      if (existingQuiz) {
        existingQuiz.difficulty = quiz.difficulty;
        existingQuiz.durationSec = quiz.durationSec;
        existingQuiz.questions = quiz.questions;
        existingQuiz.isPublished = quiz.isPublished;
        await existingQuiz.save();
        quizUpdated += 1;
      } else {
        await Quiz.create(quiz);
        quizCreated += 1;
      }
    }

    console.info(
      `[Seed] Prep modules -> created: ${moduleCreated}, updated: ${moduleUpdated}. Quizzes -> created: ${quizCreated}, updated: ${quizUpdated}.`
    );
  } finally {
    await disconnectDB();
  }
}

seedPreparationData().catch((err) => {
  console.error('[Seed] Failed to seed preparation modules:', err.message);
  process.exit(1);
});
