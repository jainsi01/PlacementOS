import { User } from './User.js';
import { StudentProfile } from './StudentProfile.js';
import { Resume } from './Resume.js';
import { Company } from './Company.js';
import { JobPosting } from './JobPosting.js';
import { Application } from './Application.js';
import { JdMatch } from './JdMatch.js';
import { InterviewSchedule } from './InterviewSchedule.js';
import { MockInterviewSession } from './MockInterviewSession.js';
import { DsaProblem } from './DsaProblem.js';
import { UserDsaProgress } from './UserDsaProgress.js';
import { PrepModule } from './PrepModule.js';
import { UserPrepProgress } from './UserPrepProgress.js';
import { Quiz } from './Quiz.js';
import { QuizAttempt } from './QuizAttempt.js';
import { Announcement } from './Announcement.js';
import { Notification } from './Notification.js';
import { AiUsageLog } from './AiUsageLog.js';
import { AuditLog } from './AuditLog.js';

export const MODEL_REGISTRY = {
  User,
  StudentProfile,
  Resume,
  Company,
  JobPosting,
  Application,
  JdMatch,
  InterviewSchedule,
  MockInterviewSession,
  DsaProblem,
  UserDsaProgress,
  PrepModule,
  UserPrepProgress,
  Quiz,
  QuizAttempt,
  Announcement,
  Notification,
  AiUsageLog,
  AuditLog,
};

export async function syncAllModelIndexes() {
  const results = [];
  for (const [modelName, Model] of Object.entries(MODEL_REGISTRY)) {
    const dropped = await Model.syncIndexes();
    results.push({
      modelName,
      collection: Model.collection.name,
      droppedIndexes: dropped,
    });
  }
  return results;
}

export {
  User,
  StudentProfile,
  Resume,
  Company,
  JobPosting,
  Application,
  JdMatch,
  InterviewSchedule,
  MockInterviewSession,
  DsaProblem,
  UserDsaProgress,
  PrepModule,
  UserPrepProgress,
  Quiz,
  QuizAttempt,
  Announcement,
  Notification,
  AiUsageLog,
  AuditLog,
};
