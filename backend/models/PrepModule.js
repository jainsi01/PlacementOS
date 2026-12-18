import mongoose from 'mongoose';

const prepModuleSchema = new mongoose.Schema(
  {
    category: {
      type: String,
      enum: ['quant', 'logical', 'verbal', 'os', 'dbms', 'cn', 'oops'],
      required: true,
    },
    topicName: {
      type: String,
      required: true,
      trim: true,
    },
    subtopics: {
      type: [String],
      default: [],
    },
    order: {
      type: Number,
      min: 1,
      default: 1,
    },
  },
  {
    timestamps: true,
    strict: true,
    collection: 'prepModules',
  }
);

prepModuleSchema.index({ category: 1, order: 1 });

export const PrepModule =
  mongoose.models.PrepModule || mongoose.model('PrepModule', prepModuleSchema);
