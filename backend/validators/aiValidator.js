import { z } from 'zod';

const objectIdRegex = /^[a-f\d]{24}$/i;

export const resumeIdParamSchema = z.object({
  resumeId: z.string().trim().regex(objectIdRegex, 'Invalid resume identifier.'),
});

export const sessionIdParamSchema = z.object({
  sessionId: z.string().trim().regex(objectIdRegex, 'Invalid mock interview session identifier.'),
});

export const jobMatchParamSchema = z.object({
  id: z.string().trim().regex(objectIdRegex, 'Invalid job identifier.'),
});

export const listResumesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const analyzeResumeQuerySchema = z.object({
  force: z.enum(['true', 'false']).optional().default('false'),
});

export const jobMatchBodySchema = z.object({
  resumeId: z.string().trim().regex(objectIdRegex, 'Valid resumeId is required.'),
  force: z.boolean().optional().default(false),
});

export const startMockInterviewSchema = z.object({
  targetRole: z.string().trim().min(2, 'Target role is required.').max(120),
  interviewType: z.enum(['technical', 'behavioral', 'mixed']).default('mixed'),
  difficulty: z.enum(['easy', 'medium', 'hard']).default('medium'),
  linkedJobId: z
    .string()
    .trim()
    .regex(objectIdRegex, 'Invalid linkedJobId.')
    .optional()
    .nullable(),
  maxQuestions: z.coerce.number().int().min(2).max(15).default(6),
});

export const listMockInterviewsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  status: z.enum(['in_progress', 'completed', 'abandoned']).optional(),
});

export const submitMockAnswerSchema = z.object({
  content: z
    .string()
    .trim()
    .min(10, 'Answer must be at least 10 characters.')
    .max(5000, 'Answer cannot exceed 5000 characters.'),
});

// Strict Zod schemas for Gemini JSON outputs
export const geminiResumeAnalysisSchema = z.object({
  readinessScore: z.number().min(0).max(100),
  summary: z.string().trim().min(10).max(1200),
  educationFeedback: z.string().trim().min(5).max(800),
  projectsFeedback: z.string().trim().min(5).max(800),
  strengths: z.array(z.string().trim().min(2).max(300)).min(1).max(8),
  improvements: z.array(z.string().trim().min(2).max(300)).min(1).max(8),
  detectedSkills: z.array(z.string().trim().min(1).max(60)).max(30),
  missingKeywords: z.array(z.string().trim().min(1).max(60)).max(25),
});

export const geminiJdMatchSchema = z.object({
  matchScore: z.number().min(0).max(100),
  explanation: z.string().trim().min(15).max(1500),
  matchedSkills: z.array(z.string().trim().min(1).max(60)).max(25),
  missingSkills: z.array(z.string().trim().min(1).max(60)).max(25),
  tailoringTips: z.array(z.string().trim().min(2).max(350)).min(1).max(8),
});

export const geminiMockQuestionSchema = z.object({
  question: z.string().trim().min(10).max(1500),
});

export const geminiMockEvaluationSchema = z.object({
  overallScore: z.number().min(0).max(100),
  technicalScore: z.number().min(0).max(100),
  communicationScore: z.number().min(0).max(100),
  problemSolvingScore: z.number().min(0).max(100),
  feedbackSummary: z.string().trim().min(10).max(1200),
  strengths: z.array(z.string().trim().min(2).max(300)).min(1).max(6),
  weaknesses: z.array(z.string().trim().min(2).max(300)).min(1).max(6),
  actionPlan: z.array(z.string().trim().min(2).max(300)).min(1).max(6),
});
