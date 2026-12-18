const TIER_RANK = Object.freeze({
  none: 0,
  standard: 1,
  dream: 2,
  super_dream: 3,
});

export function evaluateStudentEligibility({ profile, job, companyTier = 'standard' }) {
  if (!profile) {
    return { isEligible: false, reasons: ['Student profile incomplete'] };
  }
  if (!job?.eligibility) {
    return { isEligible: false, reasons: ['Job eligibility criteria unavailable'] };
  }

  const reasons = [];

  if (profile.verificationStatus !== 'verified') {
    reasons.push('Academic profile pending T&P verification');
  }

  const allowedBranches = job.eligibility.allowedBranches || [];
  if (allowedBranches.length > 0 && !allowedBranches.includes(profile.branch)) {
    reasons.push(`Restricted to ${allowedBranches.join(', ')}`);
  }

  const minCgpa = job.eligibility.minCgpa ?? 0;
  if (profile.cgpa < minCgpa) {
    reasons.push(`Requires minimum CGPA ${Number(minCgpa).toFixed(2)} (yours: ${Number(profile.cgpa).toFixed(2)})`);
  }

  const maxBacklogs = job.eligibility.maxBacklogs ?? 0;
  if (profile.activeBacklogs > maxBacklogs) {
    reasons.push(`Max ${maxBacklogs} active backlogs allowed`);
  }

  const targetBatches = job.eligibility.targetBatches || [];
  if (targetBatches.length > 0 && !targetBatches.includes(profile.batchYear)) {
    reasons.push(`Open only for ${targetBatches.join(', ')} batch`);
  }

  if (profile.placementStatus === 'opted_out') {
    reasons.push('Student has opted out of campus placements');
  } else if (profile.placementStatus === 'placed') {
    const allowUpgrades = job.eligibility.allowPlacedUpgrades ?? true;
    const currentRank = TIER_RANK[profile.highestOfferTier || 'standard'] ?? 1;
    const jobRank = TIER_RANK[companyTier] ?? 1;

    if (!allowUpgrades) {
      reasons.push('Drive is closed to already-placed students');
    } else if (jobRank <= currentRank) {
      reasons.push(`Placed students may only apply above their current offer tier (${profile.highestOfferTier})`);
    }
  }

  const deadlinePassed = job.deadlineAt ? new Date(job.deadlineAt).getTime() < Date.now() : false;
  if (job.status !== 'open' || deadlinePassed) {
    reasons.push('Application window closed');
  }

  return {
    isEligible: reasons.length === 0,
    reasons,
  };
}
