import mongoose from 'mongoose';

const companySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Company name is required'],
      trim: true,
      maxlength: 140,
    },
    nameLower: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    industry: {
      type: String,
      trim: true,
      default: '',
    },
    website: {
      type: String,
      trim: true,
      default: '',
    },
    location: {
      type: String,
      trim: true,
      default: '',
    },
    tier: {
      type: String,
      enum: ['standard', 'dream', 'super_dream'],
      default: 'standard',
    },
    pocName: {
      type: String,
      trim: true,
      default: '',
    },
    pocEmail: {
      type: String,
      trim: true,
      lowercase: true,
      default: '',
    },
    description: {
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
    collection: 'companies',
  }
);

companySchema.pre('validate', function normalizeName() {
  if (this.name) {
    this.nameLower = this.name.trim().toLowerCase();
  }
});

companySchema.index({ nameLower: 1 }, { unique: true });
companySchema.index({ tier: 1 });

export const Company = mongoose.models.Company || mongoose.model('Company', companySchema);
