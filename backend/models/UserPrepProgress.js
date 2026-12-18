import mongoose from 'mongoose';

const userPrepProgressSchema = new mongoose.Schema(
  {
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    moduleId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PrepModule',
      required: true,
    },
    completedSubtopics: {
      type: [String],
      default: [],
    },
    confidenceLevel: {
      type: Number,
      min: 1,
      max: 5,
      default: 3,
    },
  },
  {
    timestamps: true,
    strict: true,
    collection: 'userPrepProgress',
  }
);

userPrepProgressSchema.index({ studentId: 1, moduleId: 1 }, { unique: true });

export const UserPrepProgress =
  mongoose.models.UserPrepProgress || mongoose.model('UserPrepProgress', userPrepProgressSchema);
