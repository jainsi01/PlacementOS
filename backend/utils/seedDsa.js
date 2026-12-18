import { connectDB, disconnectDB } from '../config/db.js';
import { DsaProblem } from '../models/index.js';

const CURATED_DSA_PROBLEMS = [
  {
    title: 'LRU Cache',
    slug: 'lru-cache',
    difficulty: 'medium',
    topics: ['Design', 'Hashing'],
    companyTags: ['Atlassian', 'Razorpay', 'Amazon'],
    externalUrl: 'https://leetcode.com/problems/lru-cache/',
  },
  {
    title: 'Course Schedule II',
    slug: 'course-schedule-ii',
    difficulty: 'medium',
    topics: ['Graphs', 'Topological Sort'],
    companyTags: ['Razorpay', 'Uber'],
    externalUrl: 'https://leetcode.com/problems/course-schedule-ii/',
  },
  {
    title: 'Merge K Sorted Lists',
    slug: 'merge-k-sorted-lists',
    difficulty: 'hard',
    topics: ['Heaps', 'Linked List'],
    companyTags: ['Goldman Sachs', 'Google'],
    externalUrl: 'https://leetcode.com/problems/merge-k-sorted-lists/',
  },
  {
    title: 'Longest Substring Without Repeating Characters',
    slug: 'longest-substring-without-repeating-characters',
    difficulty: 'medium',
    topics: ['Sliding Window', 'Strings'],
    companyTags: ['Postman', 'Microsoft'],
    externalUrl: 'https://leetcode.com/problems/longest-substring-without-repeating-characters/',
  },
  {
    title: 'Median of Two Sorted Arrays',
    slug: 'median-of-two-sorted-arrays',
    difficulty: 'hard',
    topics: ['Binary Search', 'Arrays'],
    companyTags: ['Goldman Sachs', 'Adobe'],
    externalUrl: 'https://leetcode.com/problems/median-of-two-sorted-arrays/',
  },
  {
    title: 'Valid Parentheses',
    slug: 'valid-parentheses',
    difficulty: 'easy',
    topics: ['Stacks', 'Strings'],
    companyTags: ['Cisco', 'Atlassian'],
    externalUrl: 'https://leetcode.com/problems/valid-parentheses/',
  },
  {
    title: 'Coin Change',
    slug: 'coin-change',
    difficulty: 'medium',
    topics: ['Dynamic Programming'],
    companyTags: ['Atlassian', 'Flipkart'],
    externalUrl: 'https://leetcode.com/problems/coin-change/',
  },
  {
    title: 'Word Ladder',
    slug: 'word-ladder',
    difficulty: 'hard',
    topics: ['Graphs', 'BFS'],
    companyTags: ['Flipkart', 'Amazon'],
    externalUrl: 'https://leetcode.com/problems/word-ladder/',
  },
  {
    title: 'Binary Tree Level Order Traversal',
    slug: 'binary-tree-level-order-traversal',
    difficulty: 'easy',
    topics: ['Trees', 'BFS'],
    companyTags: ['Razorpay', 'Cisco'],
    externalUrl: 'https://leetcode.com/problems/binary-tree-level-order-traversal/',
  },
  {
    title: 'Trapping Rain Water',
    slug: 'trapping-rain-water',
    difficulty: 'hard',
    topics: ['Two Pointers', 'Arrays'],
    companyTags: ['Atlassian', 'Goldman Sachs'],
    externalUrl: 'https://leetcode.com/problems/trapping-rain-water/',
  },
  {
    title: 'Number of Islands',
    slug: 'number-of-islands',
    difficulty: 'medium',
    topics: ['Graphs', 'DFS'],
    companyTags: ['Postman', 'Amazon'],
    externalUrl: 'https://leetcode.com/problems/number-of-islands/',
  },
  {
    title: 'Search in Rotated Sorted Array',
    slug: 'search-in-rotated-sorted-array',
    difficulty: 'medium',
    topics: ['Binary Search', 'Arrays'],
    companyTags: ['Cisco', 'Microsoft'],
    externalUrl: 'https://leetcode.com/problems/search-in-rotated-sorted-array/',
  },
];

async function seedDsa() {
  try {
    await connectDB();
    let upserted = 0;

    for (const item of CURATED_DSA_PROBLEMS) {
      await DsaProblem.updateOne(
        { slug: item.slug, createdBy: null },
        { $set: { ...item, isSystemCurated: true, createdBy: null } },
        { upsert: true }
      );
      upserted += 1;
    }

    console.info(`[Seed] Seeded ${upserted} curated DSA problems.`);
  } finally {
    await disconnectDB();
  }
}

seedDsa();
