import mongoose from 'mongoose';

const dsaProblemSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
    },
    slug: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    difficulty: {
      type: String,
      enum: ['easy', 'medium', 'hard'],
      required: true,
    },
    topics: {
      type: [String],
      default: [],
    },
    companyTags: {
      type: [String],
      default: [],
    },
    externalUrl: {
      type: String,
      trim: true,
      default: '',
    },
    isSystemCurated: {
      type: Boolean,
      default: false,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true,
    strict: true,
    collection: 'dsaProblems',
  }
);

dsaProblemSchema.index({ slug: 1, createdBy: 1 }, { unique: true });
dsaProblemSchema.index({ difficulty: 1, topics: 1 });
dsaProblemSchema.index({ isSystemCurated: 1, createdBy: 1 });

export const DsaProblem =
  mongoose.models.DsaProblem || mongoose.model('DsaProblem', dsaProblemSchema);
