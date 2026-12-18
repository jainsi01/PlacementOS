import mongoose from 'mongoose';

const mockInterviewSessionSchema = new mongoose.Schema(
  {
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    targetRole: {
      type: String,
      required: true,
      trim: true,
    },
    interviewType: {
      type: String,
      enum: ['technical', 'behavioral', 'mixed'],
      default: 'mixed',
    },
    difficulty: {
      type: String,
      enum: ['easy', 'medium', 'hard'],
      default: 'medium',
    },
    linkedJobId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'JobPosting',
      default: null,
    },
    maxQuestions: {
      type: Number,
      min: 2,
      max: 15,
      default: 6,
    },
    status: {
      type: String,
      enum: ['in_progress', 'completed', 'abandoned'],
      default: 'in_progress',
    },
    messages: [
      {
        sender: { type: String, enum: ['ai', 'student'], required: true },
        content: { type: String, required: true },
        timestamp: { type: Date, default: Date.now },
      },
    ],
    evaluation: {
      overallScore: { type: Number, min: 0, max: 100 },
      technicalScore: { type: Number, min: 0, max: 100 },
      communicationScore: { type: Number, min: 0, max: 100 },
      problemSolvingScore: { type: Number, min: 0, max: 100 },
      feedbackSummary: { type: String, default: '' },
      strengths: { type: [String], default: [] },
      weaknesses: { type: [String], default: [] },
      actionPlan: { type: [String], default: [] },
    },
    completedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    strict: true,
    collection: 'mockInterviewSessions',
  }
);

mockInterviewSessionSchema.index({ studentId: 1, createdAt: -1 });
mockInterviewSessionSchema.index({ studentId: 1, status: 1 });

export const MockInterviewSession =
  mongoose.models.MockInterviewSession ||
  mongoose.model('MockInterviewSession', mockInterviewSessionSchema);
