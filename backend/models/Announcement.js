import mongoose from 'mongoose';

const announcementSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    body: {
      type: String,
      required: true,
      trim: true,
    },
    priority: {
      type: String,
      enum: ['normal', 'urgent'],
      default: 'normal',
    },
    isPinned: {
      type: Boolean,
      default: false,
    },
    targetAudience: {
      type: {
        type: String,
        enum: ['all', 'batch', 'branch', 'job_applicants'],
        default: 'all',
      },
      values: {
        type: [String],
        default: [],
      },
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
    collection: 'announcements',
  }
);

announcementSchema.index({ isPinned: -1, createdAt: -1 });
announcementSchema.index({ 'targetAudience.type': 1, 'targetAudience.values': 1 });

export const Announcement =
  mongoose.models.Announcement || mongoose.model('Announcement', announcementSchema);
