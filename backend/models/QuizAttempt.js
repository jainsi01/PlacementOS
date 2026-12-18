import mongoose from 'mongoose';

const quizAttemptSchema = new mongoose.Schema(
  {
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    quizId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Quiz',
      required: true,
    },
    score: {
      type: Number,
      min: 0,
      required: true,
    },
    totalQuestions: {
      type: Number,
      min: 1,
      required: true,
    },
    percentage: {
      type: Number,
      min: 0,
      max: 100,
      required: true,
    },
    timeTakenSec: {
      type: Number,
      min: 0,
      default: 0,
    },
    answers: [
      {
        questionIndex: { type: Number, required: true },
        selectedIndex: { type: Number, required: true },
        isCorrect: { type: Boolean, required: true },
      },
    ],
    submittedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
    strict: true,
    collection: 'quizAttempts',
  }
);

quizAttemptSchema.index({ studentId: 1, submittedAt: -1 });
quizAttemptSchema.index({ studentId: 1, quizId: 1 });

export const QuizAttempt =
  mongoose.models.QuizAttempt || mongoose.model('QuizAttempt', quizAttemptSchema);
