import mongoose from 'mongoose';

const interviewScheduleSchema = new mongoose.Schema(
  {
    applicationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Application',
      required: true,
    },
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
    roundName: {
      type: String,
      required: true,
      trim: true,
    },
    scheduledAt: {
      type: Date,
      required: true,
    },
    durationMinutes: {
      type: Number,
      min: 10,
      max: 300,
      default: 45,
    },
    mode: {
      type: String,
      enum: ['online', 'offline'],
      required: true,
    },
    locationOrLink: {
      type: String,
      required: true,
      trim: true,
    },
    status: {
      type: String,
      enum: ['scheduled', 'completed', 'cancelled', 'rescheduled'],
      default: 'scheduled',
    },
    studentPrepNotes: {
      type: String,
      trim: true,
      default: '',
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
    collection: 'interviewSchedules',
  }
);

interviewScheduleSchema.index({ studentId: 1, scheduledAt: 1 });
interviewScheduleSchema.index({ applicationId: 1, status: 1 });
interviewScheduleSchema.index({ jobId: 1, scheduledAt: 1 });

export const InterviewSchedule =
  mongoose.models.InterviewSchedule || mongoose.model('InterviewSchedule', interviewScheduleSchema);
