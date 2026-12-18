import mongoose from 'mongoose';
import { Application, Company, JdMatch, JobPosting, Resume } from '../models/index.js';
import { AppError, ForbiddenError, NotFoundError } from '../utils/AppError.js';
import { buildPaginationMeta, parsePagination } from '../utils/pagination.js';
import { extractPdfTextAndHash } from '../utils/pdfExtractor.js';
import {
  AI_SCORE_DISCLAIMER,
  analyzeResumeWithGemini,
  assertAiQuotaAvailable,
  incrementAiUsage,
  matchJdWithGemini,
} from './geminiService.js';
import { deleteResumePdf, readResumePdf, saveResumePdf } from './storageService.js';

function assertDbReady() {
  if (mongoose.connection.readyState !== 1) {
    throw new AppError('Database connection is currently unavailable.', 503, 'DATABASE_UNAVAILABLE');
  }
}

function formatResume(doc, includeText = false) {
  const result = {
    id: String(doc._id),
    studentId: String(doc.studentId),
    title: doc.title,
    originalFilename: doc.originalFilename,
    fileSizeBytes: doc.fileSizeBytes,
    extractedTextHash: doc.extractedTextHash,
    aiAnalysis: doc.aiAnalysis?.analyzedAt
      ? {
          readinessScore: doc.aiAnalysis.atsScore,
          atsScore: doc.aiAnalysis.atsScore,
          summary: doc.aiAnalysis.summary,
          educationFeedback: doc.aiAnalysis.educationFeedback || '',
          projectsFeedback: doc.aiAnalysis.projectsFeedback || '',
          strengths: doc.aiAnalysis.strengths || [],
          improvements: doc.aiAnalysis.improvements || [],
          detectedSkills: doc.aiAnalysis.detectedSkills || [],
          missingKeywords: doc.aiAnalysis.missingKeywords || [],
          scoreDisclaimer: doc.aiAnalysis.scoreDisclaimer || AI_SCORE_DISCLAIMER,
          analyzedAt: doc.aiAnalysis.analyzedAt,
        }
      : null,
    isDefault: Boolean(doc.isDefault),
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
  if (includeText) {
    result.extractedText = doc.extractedText;
  }
  return result;
}

export async function listMyResumes({ studentId, query }) {
  assertDbReady();

  const pagination = parsePagination(query, { page: 1, limit: 20, maxLimit: 50 });
  const filter = { studentId, isArchived: false };

  const [total, docs] = await Promise.all([
    Resume.countDocuments(filter),
    Resume.find(filter)
      .sort({ isDefault: -1, createdAt: -1 })
      .skip(pagination.skip)
      .limit(pagination.limit)
      .lean(),
  ]);

  return {
    resumes: docs.map((doc) => formatResume(doc)),
    meta: buildPaginationMeta({ page: pagination.page, limit: pagination.limit, total }),
  };
}

export async function uploadResume({ studentId, file, title }) {
  assertDbReady();

  const { extractedText, extractedTextHash } = extractPdfTextAndHash(file.buffer);
  const storageKey = await saveResumePdf({ studentId, buffer: file.buffer });

  try {
    const existingCount = await Resume.countDocuments({ studentId, isArchived: false });
    const cleanTitle =
      (title && title.trim()) ||
      String(file.originalname || 'Resume.pdf').replace(/\.pdf$/i, '').slice(0, 140) ||
      'Student Resume';

    const doc = await Resume.create({
      studentId,
      title: cleanTitle,
      storageKey,
      originalFilename: file.originalname || 'resume.pdf',
      mimeType: 'application/pdf',
      fileSizeBytes: file.size,
      extractedText,
      extractedTextHash,
      isDefault: existingCount === 0,
      isArchived: false,
    });

    return formatResume(doc);
  } catch (err) {
    await deleteResumePdf(storageKey).catch(() => {});
    throw err;
  }
}

export async function downloadResume({ requesterId, requesterRole, resumeId }) {
  assertDbReady();

  const doc = await Resume.findById(resumeId).lean();
  if (!doc) {
    throw new NotFoundError('Resume not found.');
  }

  const isOwner = String(doc.studentId) === String(requesterId);
  if (!isOwner && requesterRole !== 'admin') {
    throw new ForbiddenError('You do not have permission to download this resume.');
  }

  try {
    const buffer = await readResumePdf(doc.storageKey);
    return {
      buffer,
      filename: doc.originalFilename || `${doc.title || 'resume'}.pdf`,
    };
  } catch (err) {
    if (err?.code === 'ENOENT') {
      throw new NotFoundError('Stored resume PDF file could not be found.');
    }
    throw err;
  }
}

export async function setDefaultResume({ studentId, resumeId }) {
  assertDbReady();

  const doc = await Resume.findById(resumeId);
  if (!doc || doc.isArchived) {
    throw new NotFoundError('Resume not found.');
  }

  if (String(doc.studentId) !== String(studentId)) {
    throw new ForbiddenError('You do not have permission to update this resume.');
  }

  await Resume.updateMany(
    { studentId, _id: { $ne: doc._id }, isDefault: true },
    { $set: { isDefault: false } }
  );

  doc.isDefault = true;
  await doc.save();

  return formatResume(doc);
}

export async function deleteOrArchiveResume({ studentId, resumeId }) {
  assertDbReady();

  const doc = await Resume.findById(resumeId);
  if (!doc || doc.isArchived) {
    throw new NotFoundError('Resume not found.');
  }

  if (String(doc.studentId) !== String(studentId)) {
    throw new ForbiddenError('You do not have permission to delete this resume.');
  }

  const referenced = await Application.exists({ resumeId: doc._id });
  const wasDefault = Boolean(doc.isDefault);

  if (referenced) {
    doc.isArchived = true;
    doc.isDefault = false;
    await doc.save();
  } else {
    await Resume.deleteOne({ _id: doc._id });
    await deleteResumePdf(doc.storageKey);
  }

  if (wasDefault) {
    const fallback = await Resume.findOne({ studentId, isArchived: false }).sort({ createdAt: -1 });
    if (fallback) {
      fallback.isDefault = true;
      await fallback.save();
    }
  }

  return {
    deleted: !referenced,
    archived: Boolean(referenced),
    id: String(doc._id),
  };
}

export async function analyzeResume({ studentId, resumeId, force = false }) {
  assertDbReady();

  const doc = await Resume.findById(resumeId);
  if (!doc || doc.isArchived) {
    throw new NotFoundError('Resume not found.');
  }

  if (String(doc.studentId) !== String(studentId)) {
    throw new ForbiddenError('You do not have permission to analyze this resume.');
  }

  if (!force && doc.aiAnalysis?.analyzedAt) {
    return {
      cached: true,
      resume: formatResume(doc),
    };
  }

  await assertAiQuotaAvailable({ userId: studentId, feature: 'resume_analysis' });

  const analysis = await analyzeResumeWithGemini({
    resumeText: doc.extractedText,
    targetRole: doc.title,
  });

  doc.aiAnalysis = {
    atsScore: Math.round(analysis.readinessScore),
    summary: analysis.summary,
    educationFeedback: analysis.educationFeedback,
    projectsFeedback: analysis.projectsFeedback,
    strengths: analysis.strengths,
    improvements: analysis.improvements,
    detectedSkills: analysis.detectedSkills,
    missingKeywords: analysis.missingKeywords,
    scoreDisclaimer: AI_SCORE_DISCLAIMER,
    analyzedAt: new Date(),
  };

  await doc.save();
  await incrementAiUsage({ userId: studentId, feature: 'resume_analysis' });

  return {
    cached: false,
    resume: formatResume(doc),
  };
}

export async function matchJobWithResume({ studentId, jobId, resumeId, force = false }) {
  assertDbReady();

  const [job, resume] = await Promise.all([
    JobPosting.findById(jobId).lean(),
    Resume.findById(resumeId).lean(),
  ]);

  if (!job || job.status === 'draft') {
    throw new NotFoundError('Job posting not found.');
  }

  if (!resume || resume.isArchived) {
    throw new NotFoundError('Resume not found.');
  }

  if (String(resume.studentId) !== String(studentId)) {
    throw new ForbiddenError('You cannot run JD matching using another student’s resume.');
  }

  if (!force) {
    const existing = await JdMatch.findOne({ resumeId: resume._id, jobId: job._id }).lean();
    if (existing) {
      return {
        cached: true,
        match: {
          id: String(existing._id),
          jobId: String(existing.jobId),
          resumeId: String(existing.resumeId),
          matchScore: existing.matchScore,
          explanation: existing.explanation || '',
          matchedSkills: existing.matchedSkills || [],
          missingSkills: existing.missingSkills || [],
          tailoringTips: existing.tailoringTips || [],
          scoreDisclaimer: existing.scoreDisclaimer || AI_SCORE_DISCLAIMER,
          updatedAt: existing.updatedAt,
        },
      };
    }
  }

  await assertAiQuotaAvailable({ userId: studentId, feature: 'jd_match' });

  const company = await Company.findById(job.companyId).select('name').lean();
  const jobTitle = company?.name ? `${job.title} at ${company.name}` : job.title;

  const matchResult = await matchJdWithGemini({
    resumeText: resume.extractedText,
    jobTitle,
    requiredSkills: job.requiredSkills || [],
    jobDescription: job.description,
  });

  const saved = await JdMatch.findOneAndUpdate(
    { resumeId: resume._id, jobId: job._id },
    {
      $set: {
        studentId,
        matchScore: Math.round(matchResult.matchScore),
        explanation: matchResult.explanation,
        matchedSkills: matchResult.matchedSkills,
        missingSkills: matchResult.missingSkills,
        tailoringTips: matchResult.tailoringTips,
        scoreDisclaimer: AI_SCORE_DISCLAIMER,
      },
    },
    { upsert: true, returnDocument: 'after', runValidators: true }
  ).lean();

  await incrementAiUsage({ userId: studentId, feature: 'jd_match' });

  return {
    cached: false,
    match: {
      id: String(saved._id),
      jobId: String(saved.jobId),
      resumeId: String(saved.resumeId),
      matchScore: saved.matchScore,
      explanation: saved.explanation || '',
      matchedSkills: saved.matchedSkills || [],
      missingSkills: saved.missingSkills || [],
      tailoringTips: saved.tailoringTips || [],
      scoreDisclaimer: saved.scoreDisclaimer || AI_SCORE_DISCLAIMER,
      updatedAt: saved.updatedAt,
    },
  };
}
