import mongoose from 'mongoose';

const quizSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
    },
    category: {
      type: String,
      enum: ['quant', 'logical', 'verbal', 'os', 'dbms', 'cn', 'oops'],
      required: true,
    },
    difficulty: {
      type: String,
      enum: ['easy', 'medium', 'hard'],
      default: 'medium',
    },
    durationSec: {
      type: Number,
      min: 60,
      default: 600,
    },
    questions: [
      {
        prompt: { type: String, required: true },
        options: { type: [String], required: true },
        correctIndex: { type: Number, required: true, min: 0 },
        explanation: { type: String, default: '' },
      },
    ],
    isPublished: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
    strict: true,
    collection: 'quizzes',
  }
);

quizSchema.index({ category: 1, isPublished: 1 });

export const Quiz = mongoose.models.Quiz || mongoose.model('Quiz', quizSchema);
