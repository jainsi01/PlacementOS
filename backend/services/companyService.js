import mongoose from 'mongoose';
import { AuditLog, Company, JobPosting } from '../models/index.js';
import { AppError, ConflictError, NotFoundError } from '../utils/AppError.js';
import { buildPaginationMeta, parsePagination } from '../utils/pagination.js';

function assertDbReady() {
  if (mongoose.connection.readyState !== 1) {
    throw new AppError('Database connection is currently unavailable.', 503, 'DATABASE_UNAVAILABLE');
  }
}

function formatCompany(doc, jobsCount = 0) {
  return {
    id: String(doc._id),
    name: doc.name,
    industry: doc.industry,
    website: doc.website,
    location: doc.location,
    tier: doc.tier,
    pocName: doc.pocName,
    pocEmail: doc.pocEmail,
    description: doc.description,
    jobsCount,
    createdBy: doc.createdBy ? String(doc.createdBy) : null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export async function listCompanies(query) {
  assertDbReady();

  const pagination = parsePagination(query, { page: 1, limit: 20, maxLimit: 100 });
  const filter = {};
  if (query.tier) filter.tier = query.tier;

  if (query.q) {
    const escaped = query.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'i');
    filter.$or = [{ name: regex }, { industry: regex }, { location: regex }];
  }

  const [companies, total] = await Promise.all([
    Company.find(filter)
      .sort({ createdAt: -1 })
      .skip(pagination.skip)
      .limit(pagination.limit)
      .lean(),
    Company.countDocuments(filter),
  ]);

  const companyIds = companies.map((c) => c._id);
  const jobCounts = companyIds.length
    ? await JobPosting.aggregate([
        { $match: { companyId: { $in: companyIds } } },
        { $group: { _id: '$companyId', count: { $sum: 1 } } },
      ])
    : [];
  const countMap = new Map(jobCounts.map((item) => [String(item._id), item.count]));

  return {
    data: companies.map((comp) => formatCompany(comp, countMap.get(String(comp._id)) || 0)),
    meta: buildPaginationMeta({ page: pagination.page, limit: pagination.limit, total }),
  };
}

export async function getCompanyById(companyId) {
  assertDbReady();

  const company = await Company.findById(companyId).lean();
  if (!company) {
    throw new NotFoundError('Company not found.');
  }

  const [jobsCount, recentDrives] = await Promise.all([
    JobPosting.countDocuments({ companyId: company._id }),
    JobPosting.find({ companyId: company._id })
      .select('title roleType ctcDisplay status deadlineAt')
      .sort({ createdAt: -1 })
      .limit(10)
      .lean(),
  ]);

  return {
    ...formatCompany(company, jobsCount),
    recentDrives: recentDrives.map((job) => ({
      id: String(job._id),
      title: job.title,
      roleType: job.roleType,
      ctcDisplay: job.ctcDisplay,
      status: job.status,
      deadlineAt: job.deadlineAt,
    })),
  };
}

export async function createCompany({ payload, actorId, ipAddress }) {
  assertDbReady();

  const normalizedName = payload.name.trim().toLowerCase();
  const existing = await Company.findOne({ nameLower: normalizedName }).select('_id').lean();
  if (existing) {
    throw new ConflictError(`A company named '${payload.name.trim()}' already exists.`);
  }

  const companyDoc = await Company.create({
    ...payload,
    nameLower: normalizedName,
    createdBy: actorId,
  });

  await AuditLog.create({
    actorId,
    actorRole: 'admin',
    action: 'COMPANY_CREATED',
    targetCollection: 'companies',
    targetId: String(companyDoc._id),
    metadata: { name: companyDoc.name, tier: companyDoc.tier },
    ipAddress: ipAddress || '',
  });

  return formatCompany(companyDoc, 0);
}

export async function updateCompany({ companyId, payload, actorId, ipAddress }) {
  assertDbReady();

  const companyDoc = await Company.findById(companyId);
  if (!companyDoc) {
    throw new NotFoundError('Company not found.');
  }

  if (payload.name) {
    const nextLower = payload.name.trim().toLowerCase();
    const duplicate = await Company.findOne({
      nameLower: nextLower,
      _id: { $ne: companyDoc._id },
    })
      .select('_id')
      .lean();
    if (duplicate) {
      throw new ConflictError(`A company named '${payload.name.trim()}' already exists.`);
    }
    companyDoc.name = payload.name.trim();
    companyDoc.nameLower = nextLower;
  }

  const mutableFields = ['industry', 'website', 'location', 'tier', 'pocName', 'pocEmail', 'description'];
  for (const field of mutableFields) {
    if (payload[field] !== undefined) {
      companyDoc[field] = payload[field];
    }
  }

  await companyDoc.save();
  const jobsCount = await JobPosting.countDocuments({ companyId: companyDoc._id });

  await AuditLog.create({
    actorId,
    actorRole: 'admin',
    action: 'COMPANY_UPDATED',
    targetCollection: 'companies',
    targetId: String(companyDoc._id),
    metadata: payload,
    ipAddress: ipAddress || '',
  });

  return formatCompany(companyDoc, jobsCount);
}

export async function deleteCompany({ companyId, actorId, ipAddress }) {
  assertDbReady();

  const companyDoc = await Company.findById(companyId);
  if (!companyDoc) {
    throw new NotFoundError('Company not found.');
  }

  const linkedJobs = await JobPosting.countDocuments({ companyId: companyDoc._id });
  if (linkedJobs > 0) {
    throw new AppError(
      'Cannot delete a company that has associated job postings.',
      409,
      'COMPANY_HAS_JOBS'
    );
  }

  await Company.deleteOne({ _id: companyDoc._id });

  await AuditLog.create({
    actorId,
    actorRole: 'admin',
    action: 'COMPANY_DELETED',
    targetCollection: 'companies',
    targetId: String(companyDoc._id),
    metadata: { name: companyDoc.name },
    ipAddress: ipAddress || '',
  });

  return { deleted: true, id: String(companyDoc._id) };
}
