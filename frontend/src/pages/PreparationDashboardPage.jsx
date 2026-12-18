import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Code2,
  Cpu,
  ListChecks,
  Play,
  Target,
} from 'lucide-react';
import { AppLayout } from '../layouts/AppLayout';
import { PageHeader } from '../components/PageHeader';
import { Card, StatCard } from '../components/Card';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { Select } from '../components/Input';
import { Modal } from '../components/Modal';
import { AlertBanner, EmptyState, LoadingSkeleton } from '../components/Feedback';
import { ProgressBar } from '../components/Charts';
import { useToast } from '../context/ToastContext';
import {
  getQuizForAttemptApi,
  listPrepModulesApi,
  listQuizzesApi,
  submitQuizAttemptApi,
  updatePrepModuleProgressApi,
} from '../services/prepService';
import { DIFFICULTY_META, formatDateTime } from '../utils/formatters';

const DEFAULT_SUMMARY = {
  dsa: { totalProblems: 0, solvedCount: 0, masteryPercent: 0 },
  coreCs: { moduleCount: 0, completedSubtopics: 0, totalSubtopics: 0, completionPercent: 0, avgConfidence: 0 },
  aptitude: { moduleCount: 0, completedSubtopics: 0, totalSubtopics: 0, completionPercent: 0, avgConfidence: 0 },
  quizzes: { totalPublished: 0, attemptedQuizzes: 0, totalAttempts: 0, avgAccuracy: 0 },
};

const CONFIDENCE_OPTIONS = [
  { label: '1 - Needs Revision', value: '1' },
  { label: '2 - Basic Familiarity', value: '2' },
  { label: '3 - Moderate Confidence', value: '3' },
  { label: '4 - Interview Ready', value: '4' },
  { label: '5 - Strong Mastery', value: '5' },
];

function formatDuration(seconds) {
  const mins = Math.max(1, Math.round((seconds || 0) / 60));
  return `${mins} min`;
}

function formatTimer(seconds) {
  const clamped = Math.max(0, seconds);
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function PreparationDashboardPage() {
  const { addToast } = useToast();

  const [summary, setSummary] = useState(DEFAULT_SUMMARY);
  const [modules, setModules] = useState([]);
  const [quizzes, setQuizzes] = useState([]);
  const [recentAttempts, setRecentAttempts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [refreshTick, setRefreshTick] = useState(0);

  const [activeCategory, setActiveCategory] = useState('All');
  const [savingModuleId, setSavingModuleId] = useState('');

  const [checklistModule, setChecklistModule] = useState(null);
  const [selectedSubtopics, setSelectedSubtopics] = useState([]);
  const [confidenceLevel, setConfidenceLevel] = useState('3');
  const [savingChecklist, setSavingChecklist] = useState(false);

  const [quizModalOpen, setQuizModalOpen] = useState(false);
  const [loadingQuiz, setLoadingQuiz] = useState(false);
  const [activeQuiz, setActiveQuiz] = useState(null);
  const [selectedAnswers, setSelectedAnswers] = useState({});
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [submittingQuiz, setSubmittingQuiz] = useState(false);
  const [quizResult, setQuizResult] = useState(null);
  const [quizError, setQuizError] = useState('');

  useEffect(() => {
    let active = true;

    Promise.all([listPrepModulesApi({ limit: 50 }), listQuizzesApi({ limit: 50 })])
      .then(([modRes, quizRes]) => {
        if (!active) return;
        setSummary(modRes?.summary || DEFAULT_SUMMARY);
        setModules(Array.isArray(modRes?.modules) ? modRes.modules : []);
        setQuizzes(Array.isArray(quizRes?.quizzes) ? quizRes.quizzes : []);
        setRecentAttempts(Array.isArray(quizRes?.recentAttempts) ? quizRes.recentAttempts : []);
        setErrorMessage('');
      })
      .catch((err) => {
        if (!active) return;
        setErrorMessage(err?.message || 'Unable to load preparation tracker data.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [refreshTick]);

  useEffect(() => {
    if (!quizModalOpen || !activeQuiz || quizResult) return;

    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);

    return () => window.clearInterval(timer);
  }, [quizModalOpen, activeQuiz, quizResult]);

  const visibleModules = useMemo(
    () => modules.filter((m) => activeCategory === 'All' || m.group === activeCategory),
    [modules, activeCategory]
  );

  const visibleQuizzes = useMemo(
    () => quizzes.filter((q) => activeCategory === 'All' || q.group === activeCategory),
    [quizzes, activeCategory]
  );

  const handleMarkNextTopicDone = async (mod) => {
    if (!mod.nextSubtopic) return;
    setSavingModuleId(mod.id);
    try {
      const nextCompleted = [...new Set([...(mod.completedSubtopics || []), mod.nextSubtopic])];
      await updatePrepModuleProgressApi(mod.id, {
        completedSubtopics: nextCompleted,
        confidenceLevel: mod.confidenceLevel,
      });
      setRefreshTick((t) => t + 1);
      addToast({
        title: 'Progress logged',
        message: `Completed "${mod.nextSubtopic}" in ${mod.topicName}.`,
      });
    } catch (err) {
      addToast({
        variant: 'error',
        title: 'Update failed',
        message: err?.message || 'Could not update syllabus progress.',
      });
    } finally {
      setSavingModuleId('');
    }
  };

  const openChecklistModal = (mod) => {
    setChecklistModule(mod);
    setSelectedSubtopics(mod.completedSubtopics || []);
    setConfidenceLevel(String(mod.confidenceLevel ?? 3));
  };

  const toggleSubtopic = (topic) => {
    setSelectedSubtopics((prev) =>
      prev.includes(topic) ? prev.filter((item) => item !== topic) : [...prev, topic]
    );
  };

  const handleSaveChecklist = async (e) => {
    e.preventDefault();
    if (!checklistModule) return;
    setSavingChecklist(true);
    try {
      await updatePrepModuleProgressApi(checklistModule.id, {
        completedSubtopics: selectedSubtopics,
        confidenceLevel: Number(confidenceLevel),
      });
      setChecklistModule(null);
      setRefreshTick((t) => t + 1);
      addToast({
        title: 'Checklist updated',
        message: `Saved progress and confidence for ${checklistModule.topicName}.`,
      });
    } catch (err) {
      addToast({
        variant: 'error',
        title: 'Save failed',
        message: err?.message || 'Could not save preparation checklist.',
      });
    } finally {
      setSavingChecklist(false);
    }
  };

  const handleStartQuiz = async (quizSummary) => {
    setQuizModalOpen(true);
    setLoadingQuiz(true);
    setActiveQuiz(null);
    setQuizResult(null);
    setSelectedAnswers({});
    setQuizError('');

    try {
      const quizData = await getQuizForAttemptApi(quizSummary.id);
      setActiveQuiz(quizData);
      setSecondsLeft(quizData?.durationSec || 300);
    } catch (err) {
      setQuizError(err?.message || 'Could not load quiz questions.');
    } finally {
      setLoadingQuiz(false);
    }
  };

  const handleCloseQuizModal = () => {
    setQuizModalOpen(false);
    setActiveQuiz(null);
    setQuizResult(null);
    setQuizError('');
  };

  const handleSubmitQuiz = async (e) => {
    e.preventDefault();
    if (!activeQuiz) return;

    const answers = Object.entries(selectedAnswers).map(([qIdx, selIdx]) => ({
      questionIndex: Number(qIdx),
      selectedIndex: Number(selIdx),
    }));

    if (!answers.length) {
      setQuizError('Please answer at least one question before submitting.');
      return;
    }

    setQuizError('');
    setSubmittingQuiz(true);
    const timeTakenSec = Math.max(0, (activeQuiz.durationSec || 0) - secondsLeft);

    try {
      const result = await submitQuizAttemptApi(activeQuiz.id, { answers, timeTakenSec });
      setQuizResult(result);
      setRefreshTick((t) => t + 1);
      addToast({
        title: 'Quiz submitted',
        message: `Scored ${result.score}/${result.totalQuestions} (${result.percentage}%).`,
      });
    } catch (err) {
      setQuizError(err?.message || 'Failed to submit quiz answers.');
    } finally {
      setSubmittingQuiz(false);
    }
  };

  return (
    <AppLayout>
      <PageHeader
        title="Preparation Dashboard"
        subtitle="Unified view across Data Structures, Core CS fundamentals, Aptitude, and timed assessments."
        actions={
          <Link to="/student/dsa-tracker">
            <Button size="sm">
              Open DSA Tracker
              <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
        }
      />

      {errorMessage && (
        <AlertBanner
          variant="error"
          title="Unable to sync preparation dashboard"
          message={errorMessage}
          className="mb-6"
          action={
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setLoading(true);
                setRefreshTick((t) => t + 1);
              }}
            >
              Retry
            </Button>
          }
        />
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="DSA Mastery"
          value={`${summary.dsa.masteryPercent}%`}
          helper={`${summary.dsa.solvedCount} of ${summary.dsa.totalProblems} problems solved`}
          icon={Code2}
          accent="pink"
          className="animate-stagger-1"
        />
        <StatCard
          label="Core CS Subjects"
          value={`${summary.coreCs.completedSubtopics}/${summary.coreCs.totalSubtopics}`}
          helper={`Avg confidence ${summary.coreCs.avgConfidence || 0}/5`}
          icon={Cpu}
          accent="blue"
          className="animate-stagger-2"
        />
        <StatCard
          label="Aptitude Readiness"
          value={`${summary.aptitude.completedSubtopics}/${summary.aptitude.totalSubtopics}`}
          helper={`Avg confidence ${summary.aptitude.avgConfidence || 0}/5`}
          icon={BookOpen}
          accent="pink"
          className="animate-stagger-3"
        />
        <StatCard
          label="Quiz Average Accuracy"
          value={`${summary.quizzes.avgAccuracy}%`}
          helper={`${summary.quizzes.totalAttempts} timed attempts logged`}
          icon={Target}
          accent="blue"
          className="animate-stagger-4"
        />
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-control border border-line bg-surface p-1">
          {['All', 'Core CS', 'Aptitude'].map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveCategory(tab)}
              className={`rounded px-3.5 py-1.5 text-xs font-medium transition-colors ${
                activeCategory === tab ? 'bg-primary-50 text-primary-700' : 'text-ink-muted hover:text-ink'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
        <span className="text-xs text-ink-muted">
          Track syllabus subtopics and timed quizzes to measure placement readiness
        </span>
      </div>

      {loading ? (
        <Card className="mt-4 p-5">
          <LoadingSkeleton rows={5} />
        </Card>
      ) : (
        <>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {visibleModules.length === 0 ? (
              <div className="md:col-span-2">
                <EmptyState
                  icon={BookOpen}
                  title="No preparation modules available"
                  description="No syllabus modules match the selected category filter."
                  action={
                    activeCategory !== 'All' && (
                      <Button variant="outline" onClick={() => setActiveCategory('All')}>
                        Show All Modules
                      </Button>
                    )
                  }
                />
              </div>
            ) : (
              visibleModules.map((mod) => {
                const isComplete = mod.totalCount > 0 && mod.completedCount >= mod.totalCount;
                return (
                  <Card
                    key={mod.id}
                    title={mod.topicName}
                    subtitle={
                      mod.nextSubtopic
                        ? `Next topic: ${mod.nextSubtopic}`
                        : 'All syllabus checkpoints completed'
                    }
                    action={
                      <Badge tone={mod.group === 'Core CS' ? 'blue' : 'pink'}>{mod.group}</Badge>
                    }
                  >
                    <div className="space-y-4">
                      <ProgressBar
                        label={`${mod.completedCount} of ${mod.totalCount} subtopics mastered`}
                        value={mod.completedCount}
                        max={mod.totalCount || 1}
                        tone={mod.group === 'Core CS' ? 'blue' : 'pink'}
                        height="md"
                        showValue
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3.5">
                        <div className="flex items-center gap-3 text-xs text-ink-muted">
                          <span>{mod.categoryLabel}</span>
                          <span>
                            Confidence: <strong className="text-ink">{mod.confidenceLevel}/5</strong>
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            variant="ghost"
                            size="sm"
                            icon={ListChecks}
                            onClick={() => openChecklistModal(mod)}
                          >
                            Checklist
                          </Button>
                          {isComplete ? (
                            <Badge tone="emerald">
                              <CheckCircle2 className="h-3 w-3" />
                              Complete
                            </Badge>
                          ) : (
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={savingModuleId === mod.id}
                              onClick={() => handleMarkNextTopicDone(mod)}
                            >
                              {savingModuleId === mod.id ? 'Saving...' : 'Mark Next Done'}
                            </Button>
                          )}
                        </div>
                      </div>
                    </div>
                  </Card>
                );
              })
            )}
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-12">
            <Card
              title="Timed Practice Quizzes"
              subtitle="Server-graded Core CS and Aptitude drills with post-submission explanations"
              className="lg:col-span-8"
            >
              {visibleQuizzes.length === 0 ? (
                <EmptyState
                  icon={ClipboardCheck}
                  title="No published quizzes found"
                  description="Timed practice quizzes for this track will appear once published."
                />
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {visibleQuizzes.map((quiz) => {
                    const diffMeta = DIFFICULTY_META[quiz.difficulty] || {
                      label: quiz.difficulty,
                      tone: 'slate',
                    };
                    return (
                      <div
                        key={quiz.id}
                        className="flex flex-col justify-between rounded-control border border-line bg-canvas p-4"
                      >
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge tone={quiz.group === 'Core CS' ? 'blue' : 'pink'}>
                              {quiz.categoryLabel}
                            </Badge>
                            <Badge tone={diffMeta.tone}>{diffMeta.label}</Badge>
                          </div>
                          <h4 className="mt-2.5 text-sm font-semibold text-ink">{quiz.title}</h4>
                          <div className="mt-1.5 flex items-center gap-3 text-xs text-ink-muted">
                            <span>{quiz.questionCount} questions</span>
                            <span className="inline-flex items-center gap-1">
                              <Clock className="h-3 w-3" />
                              {formatDuration(quiz.durationSec)}
                            </span>
                          </div>
                        </div>

                        <div className="mt-4 flex items-center justify-between border-t border-line pt-3">
                          <span className="text-xs text-ink-muted">
                            {quiz.bestPercentage !== null ? (
                              <>
                                Best: <strong className="text-ink">{quiz.bestPercentage}%</strong>
                              </>
                            ) : (
                              'Not attempted yet'
                            )}
                          </span>
                          <Button size="sm" icon={Play} onClick={() => handleStartQuiz(quiz)}>
                            {quiz.attemptsCount > 0 ? 'Retake' : 'Start Quiz'}
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>

            <Card
              title="Recent Attempts"
              subtitle="Your latest timed assessment scores"
              className="lg:col-span-4"
            >
              {recentAttempts.length === 0 ? (
                <p className="py-8 text-center text-xs text-ink-muted">
                  Complete a timed quiz to track accuracy over time.
                </p>
              ) : (
                <div className="space-y-3">
                  {recentAttempts.map((attempt) => (
                    <div
                      key={attempt.id}
                      className="flex items-center justify-between gap-3 rounded-control border border-line bg-canvas px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-ink">
                          {attempt.quizTitle}
                        </p>
                        <p className="text-[11px] text-ink-muted">
                          {attempt.score}/{attempt.totalQuestions} correct ·{' '}
                          {formatDateTime(attempt.submittedAt)}
                        </p>
                      </div>
                      <Badge tone={attempt.percentage >= 70 ? 'emerald' : 'amber'}>
                        {attempt.percentage}%
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </>
      )}

      <Modal
        open={Boolean(checklistModule)}
        onClose={() => setChecklistModule(null)}
        title={checklistModule ? checklistModule.topicName : 'Module Checklist'}
        subtitle="Check completed subtopics and rate your current interview confidence."
      >
        {checklistModule && (
          <form onSubmit={handleSaveChecklist} className="space-y-4">
            <div className="space-y-2">
              <p className="text-xs font-medium text-ink-secondary">Syllabus Subtopics</p>
              <div className="max-h-60 space-y-2 overflow-y-auto rounded-control border border-line bg-canvas p-3">
                {(checklistModule.subtopics || []).map((topic) => {
                  const checked = selectedSubtopics.includes(topic);
                  return (
                    <label
                      key={topic}
                      className="flex cursor-pointer items-start gap-2.5 rounded px-2 py-1.5 text-xs text-ink hover:bg-surface"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleSubtopic(topic)}
                        className="mt-0.5 h-3.5 w-3.5 rounded border-line text-primary-600 focus:ring-primary-500"
                      />
                      <span className={checked ? 'font-medium text-ink' : 'text-ink-secondary'}>
                        {topic}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            <Select
              label="Confidence Rating (1–5)"
              value={confidenceLevel}
              onChange={(e) => setConfidenceLevel(e.target.value)}
              options={CONFIDENCE_OPTIONS}
            />

            <div className="flex justify-end gap-2.5 pt-2">
              <Button type="button" variant="outline" onClick={() => setChecklistModule(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={savingChecklist}>
                {savingChecklist ? 'Saving...' : 'Save Progress'}
              </Button>
            </div>
          </form>
        )}
      </Modal>

      <Modal
        open={quizModalOpen}
        onClose={handleCloseQuizModal}
        size="lg"
        title={activeQuiz ? activeQuiz.title : 'Practice Quiz'}
        subtitle={
          quizResult
            ? `Final Score: ${quizResult.score} / ${quizResult.totalQuestions} (${quizResult.percentage}%)`
            : activeQuiz
            ? `${activeQuiz.categoryLabel} · Time remaining: ${formatTimer(secondsLeft)}`
            : 'Loading quiz questions...'
        }
      >
        {loadingQuiz ? (
          <LoadingSkeleton rows={4} />
        ) : quizResult ? (
          <div className="space-y-4">
            <AlertBanner
              variant={quizResult.percentage >= 70 ? 'success' : 'info'}
              title={`Quiz Completed (${quizResult.percentage}%)`}
              message={`You answered ${quizResult.score} out of ${quizResult.totalQuestions} questions correctly in ${quizResult.timeTakenSec}s.`}
            />
            <div className="space-y-3">
              {quizResult.review.map((item) => (
                <div
                  key={item.questionIndex}
                  className="rounded-control border border-line bg-canvas p-3.5 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold text-ink">
                      Q{item.questionIndex + 1}. {item.prompt}
                    </p>
                    <Badge tone={item.isCorrect ? 'emerald' : 'pink'}>
                      {item.isCorrect ? 'Correct' : 'Incorrect'}
                    </Badge>
                  </div>
                  <p className="mt-1.5 text-ink-secondary">
                    Your answer:{' '}
                    <span className="font-medium text-ink">
                      {item.selectedIndex >= 0 ? item.options[item.selectedIndex] : 'Not answered'}
                    </span>
                  </p>
                  {!item.isCorrect && (
                    <p className="mt-0.5 text-emerald-700">
                      Correct answer: <strong>{item.options[item.correctIndex]}</strong>
                    </p>
                  )}
                  {item.explanation && (
                    <p className="mt-1.5 rounded bg-surface px-2.5 py-1.5 text-ink-muted">
                      {item.explanation}
                    </p>
                  )}
                </div>
              ))}
            </div>
            <div className="flex justify-end pt-2">
              <Button onClick={handleCloseQuizModal}>Close Review</Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmitQuiz} className="space-y-4">
            {quizError && <AlertBanner variant="error" message={quizError} />}
            {(activeQuiz?.questions || []).map((q) => (
              <div
                key={q.questionIndex}
                className="space-y-2 rounded-control border border-line bg-canvas p-4"
              >
                <p className="text-xs font-semibold text-ink">
                  Q{q.questionIndex + 1}. {q.prompt}
                </p>
                <div className="space-y-1.5">
                  {q.options.map((opt, optIdx) => (
                    <label
                      key={opt}
                      className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-xs text-ink-secondary hover:bg-surface"
                    >
                      <input
                        type="radio"
                        name={`quiz-q-${q.questionIndex}`}
                        checked={selectedAnswers[q.questionIndex] === optIdx}
                        onChange={() =>
                          setSelectedAnswers((prev) => ({
                            ...prev,
                            [q.questionIndex]: optIdx,
                          }))
                        }
                        className="h-3.5 w-3.5 border-line text-primary-600 focus:ring-primary-500"
                      />
                      <span>{opt}</span>
                    </label>
                  ))}
                </div>
              </div>
            ))}
            <div className="flex justify-end gap-2.5 pt-2">
              <Button type="button" variant="outline" onClick={handleCloseQuizModal}>
                Cancel
              </Button>
              <Button type="submit" disabled={submittingQuiz || !activeQuiz}>
                {submittingQuiz ? 'Grading...' : 'Submit Answers'}
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </AppLayout>
  );
}
