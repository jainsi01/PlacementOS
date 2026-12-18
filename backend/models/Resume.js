import mongoose from 'mongoose';

const resumeSchema = new mongoose.Schema(
  {
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 140,
    },
    storageKey: {
      type: String,
      required: true,
    },
    originalFilename: {
      type: String,
      required: true,
    },
    mimeType: {
      type: String,
      required: true,
      enum: ['application/pdf'],
    },
    fileSizeBytes: {
      type: Number,
      required: true,
      min: 1,
    },
    extractedText: {
      type: String,
      required: true,
    },
    extractedTextHash: {
      type: String,
      required: true,
    },
    aiAnalysis: {
      atsScore: { type: Number, min: 0, max: 100 },
      summary: { type: String },
      educationFeedback: { type: String, default: '' },
      projectsFeedback: { type: String, default: '' },
      strengths: { type: [String], default: [] },
      improvements: { type: [String], default: [] },
      detectedSkills: { type: [String], default: [] },
      missingKeywords: { type: [String], default: [] },
      scoreDisclaimer: {
        type: String,
        default: 'AI-generated readiness estimate for practice only; not an official employer ATS score.',
      },
      analyzedAt: { type: Date },
    },
    isDefault: {
      type: Boolean,
      default: false,
    },
    isArchived: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
    strict: true,
    collection: 'resumes',
  }
);

resumeSchema.index({ studentId: 1, isArchived: 1, createdAt: -1 });

export const Resume = mongoose.models.Resume || mongoose.model('Resume', resumeSchema);
