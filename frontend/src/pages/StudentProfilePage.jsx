import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FileText, Lock, Plus, Save, X } from 'lucide-react';
import { AppLayout } from '../layouts/AppLayout';
import { PageHeader } from '../components/PageHeader';
import { Card } from '../components/Card';
import { Input, Select, Textarea } from '../components/Input';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { AlertBanner, EmptyState, LoadingSkeleton } from '../components/Feedback';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { listMyResumesApi } from '../services/aiService';
import { getOwnProfileApi, updateOwnProfileApi } from '../services/profileService';

const BRANCH_OPTIONS = ['CSE', 'IT', 'ECE', 'EEE', 'ME', 'MCA'];

export default function StudentProfilePage() {
  const { user, updateProfile } = useAuth();
  const { addToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [saveError, setSaveError] = useState('');

  const [profile, setProfile] = useState(null);
  const [resumes, setResumes] = useState([]);
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [github, setGithub] = useState(user?.links?.github || '');
  const [linkedin, setLinkedin] = useState(user?.links?.linkedin || '');
  const [portfolio, setPortfolio] = useState(user?.links?.portfolio || '');
  const [skills, setSkills] = useState(user?.skills || []);
  const [skillInput, setSkillInput] = useState('');

  const [rollNumber, setRollNumber] = useState(user?.rollNumber || '');
  const [branch, setBranch] = useState(user?.branch || 'CSE');
  const [batchYear, setBatchYear] = useState(String(user?.batchYear || '2026'));
  const [cgpa, setCgpa] = useState(String(user?.cgpa ?? ''));
  const [activeBacklogs, setActiveBacklogs] = useState(String(user?.activeBacklogs ?? 0));

  useEffect(() => {
    let active = true;
    Promise.all([getOwnProfileApi(), listMyResumesApi({ limit: 20 }).catch(() => ({ resumes: [] }))])
      .then(([data, resumeData]) => {
        if (!active) return;
        setProfile(data);
        setResumes(Array.isArray(resumeData?.resumes) ? resumeData.resumes : []);
        setFullName(data.fullName || '');
        setPhone(data.phone || '');
        setBio(data.bio || '');
        setGithub(data.links?.github || '');
        setLinkedin(data.links?.linkedin || '');
        setPortfolio(data.links?.portfolio || '');
        setSkills(data.skills || []);
        setRollNumber(data.rollNumber || '');
        setBranch(data.branch || 'CSE');
        setBatchYear(String(data.batchYear || '2026'));
        setCgpa(String(data.cgpa ?? ''));
        setActiveBacklogs(String(data.activeBacklogs ?? 0));
      })
      .catch((err) => {
        if (active) setLoadError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const verificationStatus = profile?.verificationStatus || user?.verificationStatus || 'pending';
  const isVerified = verificationStatus === 'verified';

  const handleSave = async (e) => {
    e.preventDefault();
    setSaveError('');
    setSaving(true);

    try {
      const payload = {
        fullName,
        phone,
        bio,
        skills,
        links: { github, linkedin, portfolio },
      };

      if (!isVerified) {
        payload.rollNumber = rollNumber;
        payload.branch = branch;
        payload.batchYear = Number(batchYear);
        payload.cgpa = Number(cgpa);
        payload.activeBacklogs = Number(activeBacklogs || 0);
      }

      const updated = await updateOwnProfileApi(payload);
      setProfile(updated);
      updateProfile(updated);
      addToast({ title: 'Profile updated', message: 'Your career profile has been saved.' });
    } catch (err) {
      setSaveError(err.message);
      addToast({ title: 'Update failed', message: err.message, variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleAddSkill = () => {
    const clean = skillInput.trim();
    if (clean && !skills.includes(clean)) {
      setSkills((prev) => [...prev, clean]);
    }
    setSkillInput('');
  };

  if (loading) {
    return (
      <AppLayout>
        <PageHeader title="Student Profile" subtitle="Loading your academic and career record..." />
        <LoadingSkeleton rows={6} />
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <PageHeader
        title="Student Profile"
        subtitle="Manage personal contact details, academic credentials, technical skills, and links."
        badge={
          <Badge
            tone={isVerified ? 'emerald' : verificationStatus === 'rejected' ? 'slate' : 'pink'}
            dot
          >
            {isVerified
              ? 'T&P Verified'
              : verificationStatus === 'rejected'
              ? 'Correction Requested'
              : 'Pending Verification'}
          </Badge>
        }
      />

      {loadError && <AlertBanner variant="error" title="Could not load profile" message={loadError} className="mb-6" />}
      {saveError && <AlertBanner variant="error" title="Save error" message={saveError} className="mb-6" />}

      {isVerified && (
        <AlertBanner
          variant="info"
          title="Verified Academic Fields Locked"
          message="Roll number, branch, batch year, CGPA, and active backlogs are locked post-verification. Contact the Placement Cell for official corrections."
          className="mb-6"
        />
      )}

      {verificationStatus === 'rejected' && profile?.verificationNotes && (
        <AlertBanner
          variant="warning"
          title="Placement Cell Verification Feedback"
          message={profile.verificationNotes}
          className="mb-6"
        />
      )}

      <form onSubmit={handleSave} className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          <Card title="Personal & Contact Information">
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="Full Name" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
              <Input label="Institutional Email" value={profile?.email || user?.email || ''} disabled />
              <Input label="Phone Number" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </div>
            <div className="mt-4">
              <Textarea
                label="Professional Summary"
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
              />
            </div>
          </Card>

          <Card
            title="Academic Credentials"
            action={
              <span className="inline-flex items-center gap-1 text-xs font-medium text-ink-muted">
                <Lock className="h-3.5 w-3.5" />
                {isVerified ? 'Verified Lock' : 'Editable Until Verified'}
              </span>
            }
          >
            <div className="grid gap-4 sm:grid-cols-3">
              <Input
                label="Roll Number"
                value={rollNumber}
                onChange={(e) => setRollNumber(e.target.value)}
                disabled={isVerified}
                required
              />
              <Select
                label="Branch"
                value={branch}
                onChange={(e) => setBranch(e.target.value)}
                options={BRANCH_OPTIONS}
                disabled={isVerified}
              />
              <Input
                label="Batch Year"
                type="number"
                value={batchYear}
                onChange={(e) => setBatchYear(e.target.value)}
                disabled={isVerified}
                required
              />
              <Input
                label="CGPA"
                type="number"
                step="0.01"
                min="0"
                max="10"
                value={cgpa}
                onChange={(e) => setCgpa(e.target.value)}
                disabled={isVerified}
                required
              />
              <Input
                label="Active Backlogs"
                type="number"
                min="0"
                value={activeBacklogs}
                onChange={(e) => setActiveBacklogs(e.target.value)}
                disabled={isVerified}
              />
              <Input
                label="Placement Status"
                value={(profile?.placementStatus || 'unplaced').toUpperCase()}
                disabled
              />
            </div>
          </Card>

          <Card title="Portfolio & Developer Links">
            <div className="grid gap-4 sm:grid-cols-3">
              <Input
                label="GitHub URL"
                placeholder="https://github.com/..."
                value={github}
                onChange={(e) => setGithub(e.target.value)}
              />
              <Input
                label="LinkedIn URL"
                placeholder="https://linkedin.com/in/..."
                value={linkedin}
                onChange={(e) => setLinkedin(e.target.value)}
              />
              <Input
                label="Portfolio URL"
                placeholder="https://..."
                value={portfolio}
                onChange={(e) => setPortfolio(e.target.value)}
              />
            </div>
            <div className="mt-5 flex justify-end border-t border-line pt-4">
              <Button type="submit" loading={saving}>
                <Save className="h-4 w-4" />
                Save Profile Changes
              </Button>
            </div>
          </Card>
        </div>

        <div className="space-y-6 lg:col-span-5">
          <Card title="Technical Skills">
            <div className="flex gap-2">
              <Input
                wrapperClassName="flex-1"
                placeholder="Add skill..."
                value={skillInput}
                onChange={(e) => setSkillInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddSkill();
                  }
                }}
              />
              <Button variant="outline" onClick={handleAddSkill}>
                <Plus className="h-4 w-4" />
                Add
              </Button>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {skills.map((skill) => (
                <span
                  key={skill}
                  className="inline-flex items-center gap-1.5 rounded-full border border-primary-200 bg-primary-50 px-3 py-1 text-xs font-medium text-primary-700"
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
          </Card>

          <Card
            title="Resume Vault"
            subtitle="Active PDF resumes stored for applications and AI readiness feedback"
            action={
              <Link
                to="/student/resume-analyzer"
                className="text-xs font-semibold text-primary-600 hover:text-primary-700"
              >
                Manage Resumes
              </Link>
            }
          >
            {resumes.length === 0 ? (
              <EmptyState
                icon={FileText}
                title="No resumes uploaded yet"
                description="Upload a PDF resume in the Resume Analyzer to attach it to campus applications."
                action={
                  <Link to="/student/resume-analyzer">
                    <Button size="sm" variant="outline">
                      Open Resume Analyzer
                    </Button>
                  </Link>
                }
              />
            ) : (
              <div className="space-y-2.5">
                {resumes.map((res) => (
                  <div
                    key={res.id}
                    className="flex items-center justify-between gap-2 rounded-control border border-line bg-canvas px-3 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-ink">{res.title}</p>
                      <p className="truncate text-[11px] text-ink-muted">{res.originalFilename}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {res.isDefault && <Badge tone="blue">Default</Badge>}
                      {res.aiAnalysis && (
                        <Badge tone="emerald">
                          AI Score {res.aiAnalysis.readinessScore ?? res.aiAnalysis.atsScore}
                        </Badge>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </form>
    </AppLayout>
  );
}
