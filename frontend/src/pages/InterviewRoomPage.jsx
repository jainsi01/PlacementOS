import { useEffect, useState } from 'react';
import { CheckCircle2, MessageSquare, Play, Send, Sparkles } from 'lucide-react';
import { AppLayout } from '../layouts/AppLayout';
import { PageHeader } from '../components/PageHeader';
import { Card } from '../components/Card';
import { Input, Select, Textarea } from '../components/Input';
import { Button } from '../components/Button';
import { Badge } from '../components/Badge';
import { DonutGauge, ProgressBar } from '../components/Charts';
import { AlertBanner, EmptyState, LoadingSkeleton } from '../components/Feedback';
import {
  completeMockInterviewApi,
  getMockInterviewApi,
  listMockInterviewsApi,
  sendMockInterviewAnswerApi,
  startMockInterviewApi,
} from '../services/aiService';
import { useToast } from '../context/ToastContext';
import { formatRelativeTime } from '../utils/formatters';

export default function InterviewRoomPage() {
  const { addToast } = useToast();

  const [role, setRole] = useState('Backend Software Engineer');
  const [interviewType, setInterviewType] = useState('technical');
  const [difficulty, setDifficulty] = useState('medium');

  const [sessions, setSessions] = useState([]);
  const [activeSession, setActiveSession] = useState(null);
  const [answer, setAnswer] = useState('');

  const [loadingList, setLoadingList] = useState(true);
  const [starting, setStarting] = useState(false);
  const [sending, setSending] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    let active = true;

    listMockInterviewsApi({ limit: 15 })
      .then((res) => {
        if (!active) return;
        const list = Array.isArray(res?.sessions) ? res.sessions : [];
        setSessions(list);
        setActiveSession((prev) => {
          if (prev) {
            return list.find((s) => s.id === prev.id) || prev;
          }
          return list.find((s) => s.status === 'in_progress') || list[0] || null;
        });
        setErrorMessage('');
      })
      .catch((err) => {
        if (!active) return;
        setErrorMessage(err?.message || 'Unable to load mock interview history.');
      })
      .finally(() => {
        if (active) setLoadingList(false);
      });

    return () => {
      active = false;
    };
  }, [refreshTick]);

  const handleStartSession = async () => {
    if (role.trim().length < 2) {
      setErrorMessage('Enter a target role to start a mock interview.');
      return;
    }

    setErrorMessage('');
    setStarting(true);
    try {
      const created = await startMockInterviewApi({
        targetRole: role.trim(),
        interviewType,
        difficulty,
        maxQuestions: 5,
      });
      setActiveSession(created);
      setAnswer('');
      setRefreshTick((t) => t + 1);
      addToast({
        title: 'Mock session started',
        message: `${created.targetRole} (${created.interviewType}) initialized.`,
      });
    } catch (err) {
      setErrorMessage(err?.message || 'Could not start AI mock interview.');
    } finally {
      setStarting(false);
    }
  };

  const handleSelectSession = async (sessionId) => {
    setErrorMessage('');
    try {
      const detail = await getMockInterviewApi(sessionId);
      setActiveSession(detail);
      setAnswer('');
    } catch (err) {
      setErrorMessage(err?.message || 'Could not load session transcript.');
    }
  };

  const handleSubmitAnswer = async (e) => {
    e.preventDefault();
    if (!activeSession || answer.trim().length < 10) return;

    setErrorMessage('');
    setSending(true);
    try {
      const updated = await sendMockInterviewAnswerApi(activeSession.id, answer.trim());
      setActiveSession(updated);
      setAnswer('');
      setRefreshTick((t) => t + 1);
    } catch (err) {
      setErrorMessage(err?.message || 'Failed to submit interview response.');
    } finally {
      setSending(false);
    }
  };

  const handleCompleteSession = async () => {
    if (!activeSession) return;
    setErrorMessage('');
    setCompleting(true);
    try {
      const evaluated = await completeMockInterviewApi(activeSession.id);
      setActiveSession(evaluated);
      setRefreshTick((t) => t + 1);
      addToast({
        title: 'Interview evaluated',
        message: `Overall rubric score: ${evaluated?.evaluation?.overallScore ?? '--'}/100`,
      });
    } catch (err) {
      setErrorMessage(err?.message || 'Could not generate evaluation.');
    } finally {
      setCompleting(false);
    }
  };

  const completed = activeSession?.status === 'completed';
  const answeredCount = activeSession?.answeredCount || 0;
  const maxQuestions = activeSession?.maxQuestions || 5;
  const evaluation = activeSession?.evaluation || null;

  return (
    <AppLayout>
      <PageHeader
        title="AI Mock Interview Room"
        subtitle="Practice structured technical and behavioral interviews powered by Gemini rubric evaluation."
        actions={
          <Button size="sm" icon={Play} loading={starting} onClick={handleStartSession}>
            Start New Session
          </Button>
        }
      />

      {errorMessage && (
        <AlertBanner
          variant="error"
          title="Mock Interview Notice"
          message={errorMessage}
          className="mb-6"
        />
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-4">
          <Card title="New Session Setup">
            <div className="space-y-4">
              <Input
                label="Target Role"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                placeholder="e.g., Backend Software Engineer"
              />
              <Select
                label="Interview Format"
                value={interviewType}
                onChange={(e) => setInterviewType(e.target.value)}
                options={[
                  { value: 'technical', label: 'Technical Architecture & CS' },
                  { value: 'behavioral', label: 'Behavioral (STAR Method)' },
                  { value: 'mixed', label: 'Mixed Technical + Behavioral' },
                ]}
              />
              <Select
                label="Difficulty Calibration"
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value)}
                options={[
                  { value: 'easy', label: 'Easy' },
                  { value: 'medium', label: 'Medium' },
                  { value: 'hard', label: 'Hard' },
                ]}
              />
              <Button className="w-full" icon={Play} loading={starting} onClick={handleStartSession}>
                Launch AI Interviewer
              </Button>
            </div>
          </Card>

          {activeSession && (
            <Card title="Session Progress">
              <div className="space-y-3">
                <ProgressBar
                  label={`Responses Submitted (${answeredCount}/${maxQuestions})`}
                  value={answeredCount}
                  max={maxQuestions}
                  tone="blend"
                  height="md"
                  showValue
                />
                {!completed && (
                  <Button
                    variant="secondary"
                    className="w-full"
                    loading={completing}
                    disabled={answeredCount < 2}
                    onClick={handleCompleteSession}
                  >
                    {answeredCount < 2
                      ? `Answer ${2 - answeredCount} more to evaluate`
                      : 'End & Generate Evaluation'}
                  </Button>
                )}
              </div>
            </Card>
          )}

          <Card title="Recent Sessions">
            {loadingList ? (
              <LoadingSkeleton rows={3} />
            ) : sessions.length === 0 ? (
              <p className="py-4 text-center text-xs text-ink-muted">
                No past mock interview sessions yet.
              </p>
            ) : (
              <div className="space-y-2">
                {sessions.slice(0, 6).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => handleSelectSession(s.id)}
                    className={`flex w-full items-center justify-between gap-2 rounded-control border px-3 py-2 text-left text-xs transition-colors ${
                      activeSession?.id === s.id
                        ? 'border-primary-400 bg-primary-50/50'
                        : 'border-line bg-canvas hover:bg-surface'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-ink">{s.targetRole}</p>
                      <p className="text-[11px] text-ink-muted">
                        {s.interviewType} · {formatRelativeTime(s.createdAt)}
                      </p>
                    </div>
                    <Badge tone={s.status === 'completed' ? 'emerald' : 'pink'}>
                      {s.status === 'completed'
                        ? `${s.evaluation?.overallScore ?? '--'}%`
                        : `${s.answeredCount}/${s.maxQuestions}`}
                    </Badge>
                  </button>
                ))}
              </div>
            )}
          </Card>
        </div>

        <div className="space-y-6 lg:col-span-8">
          {!activeSession ? (
            <EmptyState
              icon={MessageSquare}
              title="No active mock interview"
              description="Configure your target role and format on the left, then click Launch AI Interviewer to begin."
              action={
                <Button icon={Play} loading={starting} onClick={handleStartSession}>
                  Launch AI Interviewer
                </Button>
              }
            />
          ) : (
            <>
              <Card
                title={`${activeSession.targetRole} — ${activeSession.interviewType}`}
                subtitle={`Difficulty: ${activeSession.difficulty}`}
                action={
                  <Badge tone={completed ? 'emerald' : 'pink'} dot>
                    {completed
                      ? 'Evaluated'
                      : `Answered ${answeredCount} of ${maxQuestions}`}
                  </Badge>
                }
              >
                <div className="max-h-[420px] space-y-4 overflow-y-auto pr-1">
                  {(activeSession.messages || []).map((msg, idx) => (
                    <div
                      key={msg.id || idx}
                      className={`rounded-card border p-4 ${
                        msg.sender === 'ai'
                          ? 'border-primary-100 bg-primary-50/40'
                          : 'ml-6 border-secondary-100 bg-secondary-50/40'
                      }`}
                    >
                      <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider">
                        <span
                          className={
                            msg.sender === 'ai' ? 'text-primary-700' : 'text-secondary-700'
                          }
                        >
                          {msg.sender === 'ai' ? 'Interviewer (PlacementOS AI)' : 'Your Response'}
                        </span>
                      </div>
                      <p className="text-sm leading-relaxed text-ink">{msg.content}</p>
                    </div>
                  ))}
                </div>

                {!completed && !activeSession.readyForEvaluation && (
                  <form
                    onSubmit={handleSubmitAnswer}
                    className="mt-5 space-y-3 border-t border-line pt-4"
                  >
                    <Textarea
                      label="Your Structured Answer"
                      rows={4}
                      placeholder="State assumptions, explain trade-offs, and cite complexity or concrete metrics (min 10 chars)..."
                      value={answer}
                      onChange={(e) => setAnswer(e.target.value)}
                    />
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs text-ink-muted">
                        Minimum 2 answers required before generating rubric feedback.
                      </span>
                      <Button
                        type="submit"
                        loading={sending}
                        disabled={answer.trim().length < 10}
                      >
                        <Send className="h-4 w-4" />
                        Submit Answer
                      </Button>
                    </div>
                  </form>
                )}

                {activeSession.readyForEvaluation && !completed && (
                  <div className="mt-5 flex items-center justify-between gap-3 border-t border-line pt-4">
                    <p className="text-xs text-ink-secondary">
                      All {maxQuestions} questions answered. Generate your structured evaluation.
                    </p>
                    <Button loading={completing} onClick={handleCompleteSession}>
                      <Sparkles className="h-4 w-4" />
                      Generate Evaluation
                    </Button>
                  </div>
                )}
              </Card>

              {completed && evaluation && (
                <Card
                  title="Post-Interview Rubric Evaluation"
                  subtitle="Generated from your submitted responses"
                  action={<Badge tone="blue">Saved to Analytics</Badge>}
                >
                  {evaluation.feedbackSummary && (
                    <p className="mb-4 rounded-control border border-line bg-canvas p-3 text-xs leading-relaxed text-ink-secondary">
                      {evaluation.feedbackSummary}
                    </p>
                  )}
                  <div className="grid gap-6 sm:grid-cols-12 sm:items-center">
                    <div className="flex justify-center sm:col-span-4">
                      <DonutGauge value={evaluation.overallScore} label="Overall" size={126} />
                    </div>
                    <div className="space-y-3 sm:col-span-8">
                      <ProgressBar
                        label="Technical Accuracy"
                        value={evaluation.technicalScore}
                        tone="blue"
                        showValue
                      />
                      <ProgressBar
                        label="Communication Clarity"
                        value={evaluation.communicationScore}
                        tone="pink"
                        showValue
                      />
                      <ProgressBar
                        label="Problem Solving & Trade-offs"
                        value={evaluation.problemSolvingScore}
                        tone="blue"
                        showValue
                      />
                    </div>
                  </div>

                  <div className="mt-6 grid gap-4 border-t border-line pt-5 sm:grid-cols-2">
                    <div className="rounded-control border border-line bg-canvas p-4">
                      <h4 className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                        <CheckCircle2 className="h-4 w-4 text-primary-600" />
                        Observed Strengths
                      </h4>
                      <ul className="mt-2 list-disc space-y-1.5 pl-4 text-xs text-ink-secondary">
                        {evaluation.strengths.map((item) => (
                          <li key={item}>{item}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="rounded-control border border-secondary-100 bg-secondary-50/40 p-4">
                      <h4 className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                        <Sparkles className="h-4 w-4 text-secondary-600" />
                        Action Plan & Areas to Improve
                      </h4>
                      <ul className="mt-2 list-disc space-y-1.5 pl-4 text-xs text-ink-secondary">
                        {[...evaluation.weaknesses, ...evaluation.actionPlan].map((item) => (
                          <li key={item}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </Card>
              )}
            </>
          )}
        </div>
      </div>
    </AppLayout>
  );
}
