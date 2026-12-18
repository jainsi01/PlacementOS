import mongoose from 'mongoose';

const aiUsageLogSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    feature: {
      type: String,
      enum: ['resume_analysis', 'jd_match', 'mock_interview'],
      required: true,
    },
    dateKey: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
    },
    count: {
      type: Number,
      min: 0,
      default: 0,
    },
  },
  {
    timestamps: true,
    strict: true,
    collection: 'aiUsageLogs',
  }
);

aiUsageLogSchema.index({ userId: 1, feature: 1, dateKey: 1 }, { unique: true });

export const AiUsageLog =
  mongoose.models.AiUsageLog || mongoose.model('AiUsageLog', aiUsageLogSchema);
