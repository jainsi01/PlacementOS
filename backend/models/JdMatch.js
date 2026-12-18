import mongoose from 'mongoose';

const jdMatchSchema = new mongoose.Schema(
  {
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    jobId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'JobPosting',
      required: true,
    },
    resumeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Resume',
      required: true,
    },
    matchScore: {
      type: Number,
      min: 0,
      max: 100,
      required: true,
    },
    explanation: {
      type: String,
      default: '',
    },
    matchedSkills: {
      type: [String],
      default: [],
    },
    missingSkills: {
      type: [String],
      default: [],
    },
    tailoringTips: {
      type: [String],
      default: [],
    },
    scoreDisclaimer: {
      type: String,
      default: 'AI-generated alignment estimate; not an official employer screening score.',
    },
  },
  {
    timestamps: true,
    strict: true,
    collection: 'jdMatches',
  }
);

jdMatchSchema.index({ resumeId: 1, jobId: 1 }, { unique: true });
jdMatchSchema.index({ studentId: 1, createdAt: -1 });

export const JdMatch = mongoose.models.JdMatch || mongoose.model('JdMatch', jdMatchSchema);
