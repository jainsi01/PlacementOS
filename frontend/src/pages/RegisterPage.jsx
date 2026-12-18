import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Check, Plus, X } from 'lucide-react';
import { PublicLayout } from '../layouts/PublicLayout';
import { Input, Select } from '../components/Input';
import { Button } from '../components/Button';
import { AlertBanner } from '../components/Feedback';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

const BRANCH_OPTIONS = ['CSE', 'IT', 'ECE', 'EEE', 'ME', 'MCA'];
const BATCH_OPTIONS = ['2026', '2027', '2028'];
const SUGGESTED_SKILLS = ['React.js', 'Node.js', 'MongoDB', 'Java', 'Python', 'C++', 'SQL', 'System Design'];
const INTEREST_AREAS = [
  'Full-Stack Development',
  'Backend Engineering',
  'Data Engineering',
  'Cloud & DevOps',
  'Machine Learning',
  'Embedded Systems',
];

export default function RegisterPage() {
  const [form, setForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    college: 'National Institute of Technology',
    rollNumber: '',
    branch: 'CSE',
    batchYear: '2026',
    cgpa: '',
    activeBacklogs: '0',
    password: '',
    confirmPassword: '',
  });
  const [skills, setSkills] = useState(['React.js', 'Node.js', 'SQL']);
  const [skillInput, setSkillInput] = useState('');
  const [interests, setInterests] = useState(['Backend Engineering']);
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [loading, setLoading] = useState(false);

  const { registerStudent } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const updateField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) setErrors((prev) => ({ ...prev, [key]: '' }));
  };

  const addSkill = (val) => {
    const clean = val.trim();
    if (clean && !skills.includes(clean)) {
      setSkills((prev) => [...prev, clean]);
    }
    setSkillInput('');
  };

  const toggleInterest = (area) => {
    setInterests((prev) => (prev.includes(area) ? prev.filter((item) => item !== area) : [...prev, area]));
  };

  const validate = () => {
    const next = {};
    if (!form.fullName.trim()) next.fullName = 'Full name is required.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) next.email = 'Valid institutional email required.';
    if (!form.college.trim()) next.college = 'College / university name is required.';
    if (!form.rollNumber.trim()) next.rollNumber = 'Roll number is required.';
    const cgpaNum = Number(form.cgpa);
    if (!form.cgpa || Number.isNaN(cgpaNum) || cgpaNum < 0 || cgpaNum > 10) {
      next.cgpa = 'CGPA must be between 0.00 and 10.00.';
    }
    if (form.password.length < 8 || !/[A-Za-z]/.test(form.password) || !/\d/.test(form.password)) {
      next.password = 'Use at least 8 characters including letters and numbers.';
    }
    if (form.password !== form.confirmPassword) next.confirmPassword = 'Passwords do not match.';
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitError('');
    if (!validate()) return;
    setLoading(true);
    try {
      await registerStudent({ ...form, skills, interests });
      addToast({
        title: 'Registration submitted',
        message: 'Your academic profile is queued for T&P verification. Prep tools are ready now.',
      });
      navigate('/student/dashboard');
    } catch (err) {
      setSubmitError(err.message);
      if (Array.isArray(err.details)) {
        const fieldErrors = {};
        err.details.forEach((d) => {
          if (d.field) fieldErrors[d.field] = d.message;
        });
        setErrors((prev) => ({ ...prev, ...fieldErrors }));
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <PublicLayout>
      <div className="bg-hero-aura min-h-[calc(100vh-4rem)]">
        <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 lg:py-12">
          <div className="rounded-card border border-line bg-surface p-6 shadow-elevated sm:p-8 animate-stagger-1">
          <div className="border-b border-line pb-5">
            <h1 className="font-display text-2xl font-bold text-ink">Student Registration</h1>
            <p className="mt-1 text-sm text-ink-muted">
              Complete your verified academic profile to participate in campus placement drives.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="mt-6 space-y-8" noValidate>
            {submitError && <AlertBanner variant="error" message={submitError} />}
            {/* Section 1: Personal Details */}
            <section className="space-y-4">
              <h2 className="text-sm font-semibold text-ink">1. Personal Information</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="Full Name"
                  name="fullName"
                  placeholder="e.g., Ananya Sharma"
                  value={form.fullName}
                  onChange={(e) => updateField('fullName', e.target.value)}
                  error={errors.fullName}
                  required
                />
                <Input
                  label="University Email"
                  name="email"
                  type="email"
                  placeholder="name@university.edu"
                  value={form.email}
                  onChange={(e) => updateField('email', e.target.value)}
                  error={errors.email}
                  required
                />
                <Input
                  label="Phone Number"
                  name="phone"
                  placeholder="+91 98765 43210"
                  value={form.phone}
                  onChange={(e) => updateField('phone', e.target.value)}
                />
              </div>
            </section>

            {/* Section 2: Academic Details */}
            <section className="space-y-4 border-t border-line pt-6">
              <h2 className="text-sm font-semibold text-ink">2. College & Academic Details</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="College / Institution"
                  name="college"
                  value={form.college}
                  onChange={(e) => updateField('college', e.target.value)}
                  error={errors.college}
                  required
                />
                <Input
                  label="University Roll Number"
                  name="rollNumber"
                  placeholder="e.g., 22BCS041"
                  value={form.rollNumber}
                  onChange={(e) => updateField('rollNumber', e.target.value)}
                  error={errors.rollNumber}
                  required
                />
                <Select
                  label="Branch / Department"
                  name="branch"
                  options={BRANCH_OPTIONS}
                  value={form.branch}
                  onChange={(e) => updateField('branch', e.target.value)}
                  required
                />
                <Select
                  label="Graduating Batch"
                  name="batchYear"
                  options={BATCH_OPTIONS}
                  value={form.batchYear}
                  onChange={(e) => updateField('batchYear', e.target.value)}
                  required
                />
                <Input
                  label="Current CGPA (Out of 10)"
                  name="cgpa"
                  type="number"
                  step="0.01"
                  min="0"
                  max="10"
                  placeholder="e.g., 8.65"
                  value={form.cgpa}
                  onChange={(e) => updateField('cgpa', e.target.value)}
                  error={errors.cgpa}
                  required
                />
                <Input
                  label="Active Backlogs"
                  name="activeBacklogs"
                  type="number"
                  min="0"
                  value={form.activeBacklogs}
                  onChange={(e) => updateField('activeBacklogs', e.target.value)}
                />
              </div>
            </section>

            {/* Section 3: Skills & Interests */}
            <section className="space-y-4 border-t border-line pt-6">
              <h2 className="text-sm font-semibold text-ink">3. Technical Skills & Career Interests</h2>
              <div>
                <label className="block text-xs font-medium text-ink-secondary mb-1.5">Technical Skills</label>
                <div className="flex gap-2">
                  <Input
                    wrapperClassName="flex-1"
                    placeholder="Add a skill (e.g., TypeScript)"
                    value={skillInput}
                    onChange={(e) => setSkillInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addSkill(skillInput);
                      }
                    }}
                  />
                  <Button variant="outline" onClick={() => addSkill(skillInput)}>
                    <Plus className="h-4 w-4" />
                    Add
                  </Button>
                </div>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {skills.map((skill) => (
                    <span
                      key={skill}
                      className="inline-flex items-center gap-1 rounded-full border border-primary-200 bg-primary-50 px-2.5 py-1 text-xs font-medium text-primary-700"
                    >
                      {skill}
                      <button
                        type="button"
                        onClick={() => setSkills((prev) => prev.filter((s) => s !== skill))}
                        aria-label={`Remove ${skill}`}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-ink-muted mr-1">Quick add:</span>
                  {SUGGESTED_SKILLS.filter((s) => !skills.includes(s)).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => addSkill(s)}
                      className="rounded-full border border-line bg-canvas px-2 py-0.5 text-[11px] text-ink-secondary hover:border-primary-200 hover:text-primary-700"
                    >
                      + {s}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-ink-secondary mb-2">Role Interests</label>
                <div className="flex flex-wrap gap-2">
                  {INTEREST_AREAS.map((area) => {
                    const active = interests.includes(area);
                    return (
                      <button
                        key={area}
                        type="button"
                        onClick={() => toggleInterest(area)}
                        className={`inline-flex items-center gap-1.5 rounded-control border px-3 py-1.5 text-xs font-medium transition-colors ${
                          active
                            ? 'border-secondary-200 bg-secondary-50 text-secondary-700'
                            : 'border-line bg-surface text-ink-secondary hover:bg-slate-50'
                        }`}
                      >
                        {active && <Check className="h-3.5 w-3.5" />}
                        {area}
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* Section 4: Account Security */}
            <section className="space-y-4 border-t border-line pt-6">
              <h2 className="text-sm font-semibold text-ink">4. Account Security</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="Create Password"
                  name="password"
                  type="password"
                  placeholder="Minimum 8 characters"
                  value={form.password}
                  onChange={(e) => updateField('password', e.target.value)}
                  error={errors.password}
                  required
                />
                <Input
                  label="Confirm Password"
                  name="confirmPassword"
                  type="password"
                  placeholder="Re-enter password"
                  value={form.confirmPassword}
                  onChange={(e) => updateField('confirmPassword', e.target.value)}
                  error={errors.confirmPassword}
                  required
                />
              </div>
            </section>

            <div className="flex flex-col-reverse items-center justify-between gap-3 border-t border-line pt-6 sm:flex-row">
              <p className="text-xs text-ink-muted">
                Already registered?{' '}
                <Link to="/login" className="font-semibold text-primary-600 hover:text-primary-700">
                  Sign in here
                </Link>
              </p>
              <Button type="submit" loading={loading} size="lg" className="w-full sm:w-auto">
                Create Student Profile
              </Button>
            </div>
          </form>
        </div>
        </div>
      </div>
    </PublicLayout>
  );
}
