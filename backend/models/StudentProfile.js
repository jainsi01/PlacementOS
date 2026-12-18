import mongoose from 'mongoose';

const studentProfileSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    fullName: {
      type: String,
      required: [true, 'Full name is required'],
      trim: true,
      maxlength: 120,
    },
    rollNumber: {
      type: String,
      required: [true, 'Roll number is required'],
      uppercase: true,
      trim: true,
      maxlength: 40,
    },
    branch: {
      type: String,
      required: [true, 'Branch is required'],
      uppercase: true,
      trim: true,
      maxlength: 24,
    },
    batchYear: {
      type: Number,
      required: [true, 'Batch year is required'],
      min: 2020,
      max: 2040,
    },
    cgpa: {
      type: Number,
      required: [true, 'CGPA is required'],
      min: 0,
      max: 10,
    },
    activeBacklogs: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    phone: {
      type: String,
      trim: true,
      default: '',
    },
    bio: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: '',
    },
    skills: {
      type: [String],
      default: [],
    },
    links: {
      github: { type: String, trim: true, default: '' },
      linkedin: { type: String, trim: true, default: '' },
      portfolio: { type: String, trim: true, default: '' },
    },
    verificationStatus: {
      type: String,
      enum: ['pending', 'verified', 'rejected'],
      default: 'pending',
    },
    verificationNotes: {
      type: String,
      trim: true,
      default: '',
    },
    verifiedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    verifiedAt: {
      type: Date,
      default: null,
    },
    placementStatus: {
      type: String,
      enum: ['unplaced', 'placed', 'opted_out'],
      default: 'unplaced',
    },
    highestOfferTier: {
      type: String,
      enum: ['none', 'standard', 'dream', 'super_dream'],
      default: 'none',
    },
  },
  {
    timestamps: true,
    strict: true,
    collection: 'studentProfiles',
  }
);

studentProfileSchema.index({ userId: 1 }, { unique: true });
studentProfileSchema.index({ rollNumber: 1 }, { unique: true });
studentProfileSchema.index({ branch: 1, batchYear: 1, verificationStatus: 1, placementStatus: 1 });
studentProfileSchema.index({ cgpa: -1, activeBacklogs: 1 });

export const StudentProfile =
  mongoose.models.StudentProfile || mongoose.model('StudentProfile', studentProfileSchema);
