import mongoose from 'mongoose';

const jobPostingSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
    },
    title: {
      type: String,
      required: [true, 'Job title is required'],
      trim: true,
      maxlength: 160,
    },
    roleType: {
      type: String,
      enum: ['full_time', 'internship', 'ppo'],
      required: true,
    },
    ctcDisplay: {
      type: String,
      required: true,
      trim: true,
    },
    ctcNumeric: {
      type: Number,
      min: 0,
      default: 0,
    },
    location: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      required: true,
      trim: true,
    },
    requiredSkills: {
      type: [String],
      default: [],
    },
    eligibility: {
      allowedBranches: { type: [String], required: true, default: [] },
      minCgpa: { type: Number, min: 0, max: 10, default: 0 },
      maxBacklogs: { type: Number, min: 0, default: 0 },
      targetBatches: { type: [Number], required: true, default: [] },
      allowPlacedUpgrades: { type: Boolean, default: true },
    },
    rounds: [
      {
        name: { type: String, required: true, trim: true },
        order: { type: Number, required: true, min: 1 },
      },
    ],
    deadlineAt: {
      type: Date,
      required: true,
    },
    status: {
      type: String,
      enum: ['draft', 'open', 'closed'],
      default: 'open',
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  {
    timestamps: true,
    strict: true,
    collection: 'jobPostings',
  }
);

jobPostingSchema.index({ status: 1, deadlineAt: 1 });
jobPostingSchema.index({ companyId: 1, createdAt: -1 });
jobPostingSchema.index({ 'eligibility.targetBatches': 1, status: 1 });
jobPostingSchema.index({ 'eligibility.allowedBranches': 1, status: 1 });

export const JobPosting =
  mongoose.models.JobPosting || mongoose.model('JobPosting', jobPostingSchema);
