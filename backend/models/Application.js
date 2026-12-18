import mongoose from 'mongoose';

const applicationSchema = new mongoose.Schema(
  {
    jobId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'JobPosting',
      required: true,
    },
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    resumeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Resume',
      required: true,
    },
    resumeSnapshot: {
      title: { type: String, required: true },
      storageKey: { type: String, required: true },
      extractedTextHash: { type: String, required: true },
    },
    status: {
      type: String,
      enum: ['applied', 'shortlisted', 'assessment', 'interview', 'offered', 'rejected', 'withdrawn'],
      default: 'applied',
    },
    currentRound: {
      type: String,
      trim: true,
      default: 'Application Review',
    },
    studentNotes: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: '',
    },
    statusHistory: [
      {
        status: { type: String, required: true },
        note: { type: String, default: '' },
        changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
        timestamp: { type: Date, default: Date.now },
      },
    ],
    appliedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
    strict: true,
    collection: 'applications',
  }
);

applicationSchema.index({ jobId: 1, studentId: 1 }, { unique: true });
applicationSchema.index({ studentId: 1, appliedAt: -1 });
applicationSchema.index({ jobId: 1, status: 1 });

export const Application =
  mongoose.models.Application || mongoose.model('Application', applicationSchema);
