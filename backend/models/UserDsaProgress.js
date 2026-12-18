import mongoose from 'mongoose';

const userDsaProgressSchema = new mongoose.Schema(
  {
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    problemId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'DsaProblem',
      required: true,
    },
    status: {
      type: String,
      enum: ['todo', 'attempted', 'solved', 'revise'],
      default: 'todo',
    },
    notes: {
      type: String,
      default: '',
    },
    timeComplexity: {
      type: String,
      default: '',
    },
    spaceComplexity: {
      type: String,
      default: '',
    },
    attemptsCount: {
      type: Number,
      min: 0,
      default: 0,
    },
    lastPracticedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
    strict: true,
    collection: 'userDsaProgress',
  }
);

userDsaProgressSchema.index({ studentId: 1, problemId: 1 }, { unique: true });
userDsaProgressSchema.index({ studentId: 1, status: 1, lastPracticedAt: -1 });

export const UserDsaProgress =
  mongoose.models.UserDsaProgress || mongoose.model('UserDsaProgress', userDsaProgressSchema);
