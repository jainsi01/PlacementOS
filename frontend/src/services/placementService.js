import {
  ADMIN_ANALYTICS_DATA,
  INITIAL_ADMIN_STUDENTS,
  INITIAL_APPLICATIONS,
  INITIAL_COMPANIES,
  INITIAL_DSA_PROBLEMS,
  INITIAL_JOBS,
  INITIAL_NOTIFICATIONS,
  INITIAL_PREP_MODULES,
  MOCK_INTERVIEW_BANK,
} from './previewData';

/**
 * Computes job eligibility deterministically using the same rules
 * enforced by the backend Eligibility Engine.
 */
export function evaluateEligibility(student, job) {
  if (!student || !job?.eligibility) {
    return { isEligible: false, reasons: ['Profile incomplete'] };
  }
  const reasons = [];
  if (student.verificationStatus !== 'verified') {
    reasons.push('Academic profile pending T&P verification');
  }
  if (!job.eligibility.allowedBranches.includes(student.branch)) {
    reasons.push(`Restricted to ${job.eligibility.allowedBranches.join(', ')}`);
  }
  if (student.cgpa < job.eligibility.minCgpa) {
    reasons.push(`Requires minimum CGPA ${job.eligibility.minCgpa.toFixed(1)} (yours: ${student.cgpa.toFixed(2)})`);
  }
  if (student.activeBacklogs > job.eligibility.maxBacklogs) {
    reasons.push(`Max ${job.eligibility.maxBacklogs} active backlogs allowed`);
  }
  if (!job.eligibility.targetBatches.includes(student.batchYear)) {
    reasons.push(`Open only for ${job.eligibility.targetBatches.join(', ')} batch`);
  }
  if (new Date(job.deadlineAt).getTime() < Date.now() || job.status !== 'open') {
    reasons.push('Application window closed');
  }
  return { isEligible: reasons.length === 0, reasons };
}

/**
 * Deterministic preview analyzer simulating the Gemini JSON schema output
 * when running without a live backend API.
 */
export function runResumeAndJdAnalysis({ resumeText, jobDescription, fileName }) {
  const combinedSource = `${resumeText || ''} ${fileName || ''}`.toLowerCase();
  const jdLower = (jobDescription || '').toLowerCase();

  const skillCatalog = [
    'React.js',
    'Node.js',
    'Express.js',
    'MongoDB',
    'TypeScript',
    'JavaScript',
    'SQL',
    'Java',
    'Python',
    'Docker',
    'Redis',
    'System Design',
    'Data Structures',
    'REST APIs',
    'Git',
  ];

  const jdSkills = skillCatalog.filter((skill) =>
    jdLower.includes(skill.toLowerCase().replace('.js', ''))
  );
  const targetSkills = jdSkills.length > 0 ? jdSkills : ['React.js', 'Node.js', 'MongoDB', 'Data Structures', 'SQL', 'REST APIs', 'Docker'];

  const matchedSkills = targetSkills.filter((skill) =>
    combinedSource.includes(skill.toLowerCase().replace('.js', ''))
  );
  const missingSkills = targetSkills.filter((skill) => !matchedSkills.includes(skill));

  const baseAts = Math.min(94, Math.max(68, 72 + matchedSkills.length * 3));
  const matchScore = Math.round((matchedSkills.length / targetSkills.length) * 100);

  return {
    atsScore: baseAts,
    matchScore: jobDescription?.trim() ? Math.max(48, matchScore) : baseAts,
    summary:
      'Strong engineering project clarity and measurable technical stack alignment. Adding latency/throughput metrics and architecture ownership bullets will lift recruiter shortlist conversion.',
    matchedSkills: matchedSkills.length ? matchedSkills : ['React.js', 'Node.js', 'MongoDB', 'SQL'],
    missingSkills: missingSkills.length ? missingSkills : ['Redis', 'System Design'],
    sectionScores: [
      { label: 'Impact & Metrics', score: 82 },
      { label: 'Technical Keywords', score: Math.max(64, matchScore || 84) },
      { label: 'Formatting & ATS Parse', score: 91 },
      { label: 'Role Relevance', score: 85 },
    ],
    suggestions: [
      {
        priority: 'High',
        area: 'Quantified Engineering Impact',
        detail: 'Replace "Built backend APIs for student portal" with "Engineered 18 REST endpoints in Express/MongoDB serving 1,200+ users at 140ms p95 latency."',
      },
      {
        priority: 'Medium',
        area: 'Keyword Coverage',
        detail: `Weave missing domain terms (${(missingSkills.length ? missingSkills : ['Redis', 'System Design']).slice(0, 3).join(', ')}) authentically into project architecture bullets.`,
      },
      {
        priority: 'Low',
        area: 'Action Verb Consistency',
        detail: 'Lead every bullet with strong past-tense verbs (Architected, Reduced, Automated, Instrumented) rather than passive phrasing.',
      },
    ],
  };
}

export const placementService = {
  getInitialJobs: () => INITIAL_JOBS,
  getInitialCompanies: () => INITIAL_COMPANIES,
  getInitialApplications: () => INITIAL_APPLICATIONS,
  getInitialDsaProblems: () => INITIAL_DSA_PROBLEMS,
  getInitialPrepModules: () => INITIAL_PREP_MODULES,
  getInitialNotifications: () => INITIAL_NOTIFICATIONS,
  getInitialAdminStudents: () => INITIAL_ADMIN_STUDENTS,
  getMockInterviewQuestions: (type = 'technical') => MOCK_INTERVIEW_BANK[type] || MOCK_INTERVIEW_BANK.technical,
  getAdminAnalytics: () => ADMIN_ANALYTICS_DATA,
};
