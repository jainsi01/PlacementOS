import { useEffect, useState } from 'react';
import { CheckCircle2, Eye, Search, ShieldAlert, UserCheck, UserX, Users } from 'lucide-react';
import { AppLayout } from '../layouts/AppLayout';
import { PageHeader } from '../components/PageHeader';
import { Input } from '../components/Input';
import { Dropdown } from '../components/Dropdown';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { DataTable } from '../components/Table';
import { Modal } from '../components/Modal';
import { AlertBanner, EmptyState, LoadingSkeleton } from '../components/Feedback';
import { useToast } from '../context/ToastContext';
import { useDebounce } from '../hooks/useDebounce';
import {
  getAdminStudentDetailsApi,
  listAdminStudentsApi,
  overrideAdminStudentAcademicApi,
  updateAdminStudentStatusApi,
  verifyAdminStudentApi,
} from '../services/profileService';

export default function AdminStudentManagementPage() {
  const { addToast } = useToast();

  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [branchFilter, setBranchFilter] = useState('all');
  const [verifyFilter, setVerifyFilter] = useState('all');
  const [placementFilter, setPlacementFilter] = useState('all');
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [actionBusy, setActionBusy] = useState(false);

  const debouncedSearch = useDebounce(search, 250);

  useEffect(() => {
    let active = true;
    listAdminStudentsApi({
      q: debouncedSearch,
      branch: branchFilter,
      verificationStatus: verifyFilter,
      placementStatus: placementFilter,
      page: 1,
      limit: 50,
    })
      .then((res) => {
        if (active) {
          setStudents(res.items || []);
          setError('');
        }
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [debouncedSearch, branchFilter, verifyFilter, placementFilter]);

  const handleInspect = async (row) => {
    try {
      const details = await getAdminStudentDetailsApi(row.userId || row.id);
      setSelectedStudent(details);
    } catch (err) {
      addToast({ title: 'Could not load student details', message: err.message, variant: 'error' });
    }
  };

  const handleVerify = async (student, nextStatus) => {
    setActionBusy(true);
    try {
      const updated = await verifyAdminStudentApi(student.userId || student.id, { status: nextStatus });
      setStudents((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
      if (selectedStudent?.id === updated.id) {
        setSelectedStudent((prev) => ({ ...prev, ...updated }));
      }
      addToast({
        title: `Academic record ${nextStatus}`,
        message: `${student.fullName} (${student.rollNumber}) marked ${nextStatus}.`,
      });
    } catch (err) {
      addToast({ title: 'Verification failed', message: err.message, variant: 'error' });
    } finally {
      setActionBusy(false);
    }
  };

  const handlePlacementChange = async (student, nextPlacement) => {
    setActionBusy(true);
    try {
      const updated = await overrideAdminStudentAcademicApi(student.userId || student.id, {
        placementStatus: nextPlacement,
      });
      setStudents((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
      setSelectedStudent((prev) => ({ ...prev, ...updated }));
      addToast({ title: 'Placement status updated', message: `${student.fullName} marked ${nextPlacement}.` });
    } catch (err) {
      addToast({ title: 'Update failed', message: err.message, variant: 'error' });
    } finally {
      setActionBusy(false);
    }
  };

  const handleToggleActive = async (student) => {
    setActionBusy(true);
    try {
      const updated = await updateAdminStudentStatusApi(student.userId || student.id, !student.isActive);
      setStudents((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
      setSelectedStudent((prev) => ({ ...prev, ...updated }));
      addToast({
        title: updated.isActive ? 'Account reactivated' : 'Account suspended',
        message: `${student.fullName} is now ${updated.isActive ? 'active' : 'suspended'}.`,
      });
    } catch (err) {
      addToast({ title: 'Status update failed', message: err.message, variant: 'error' });
    } finally {
      setActionBusy(false);
    }
  };

  const columns = [
    {
      key: 'student',
      header: 'Student',
      render: (row) => (
        <div>
          <p className="font-semibold text-ink">{row.fullName}</p>
          <p className="text-xs text-ink-muted">
            {row.rollNumber} • {row.email}
          </p>
        </div>
      ),
    },
    {
      key: 'academic',
      header: 'Academic Record',
      render: (row) => (
        <div className="text-xs">
          <p className="font-medium text-ink">
            {row.branch} ({row.batchYear}) • CGPA {Number(row.cgpa).toFixed(2)}
          </p>
          <p className="text-ink-muted">{row.activeBacklogs} active backlogs</p>
        </div>
      ),
    },
    {
      key: 'verificationStatus',
      header: 'Verification',
      render: (row) => (
        <Badge
          tone={
            row.verificationStatus === 'verified'
              ? 'emerald'
              : row.verificationStatus === 'rejected'
              ? 'slate'
              : 'pink'
          }
          dot
        >
          {row.verificationStatus}
        </Badge>
      ),
    },
    {
      key: 'placementStatus',
      header: 'Placement Status',
      render: (row) => (
        <div className="flex items-center gap-2">
          <Badge tone={row.placementStatus === 'placed' ? 'blue' : 'slate'}>{row.placementStatus}</Badge>
          {!row.isActive && <Badge tone="pink">Suspended</Badge>}
        </div>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (row) => (
        <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
          {row.verificationStatus === 'pending' && (
            <Button size="sm" disabled={actionBusy} onClick={() => handleVerify(row, 'verified')}>
              Verify
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={() => handleInspect(row)}>
            <Eye className="h-3.5 w-3.5" />
            Inspect
          </Button>
        </div>
      ),
    },
  ];

  return (
    <AppLayout>
      <PageHeader
        title="Student Directory & Verification"
        subtitle="Verify academic transcripts, manage placement status, and review student accounts."
        badge={<Badge tone="blue">{students.length} Students</Badge>}
      />

      {error && <AlertBanner variant="error" title="Directory Error" message={error} className="mb-5" />}

      <div className="mb-5 flex flex-col gap-3 rounded-card border border-line bg-surface p-4 shadow-card lg:flex-row lg:items-center lg:justify-between">
        <Input
          icon={Search}
          placeholder="Search by name, roll number, or email..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          wrapperClassName="w-full lg:max-w-sm"
        />
        <div className="flex flex-wrap items-center gap-2.5">
          <Dropdown
            label="Branch"
            value={branchFilter}
            onChange={setBranchFilter}
            options={[
              { value: 'all', label: 'All Branches' },
              { value: 'CSE', label: 'CSE' },
              { value: 'IT', label: 'IT' },
              { value: 'ECE', label: 'ECE' },
              { value: 'EEE', label: 'EEE' },
            ]}
          />
          <Dropdown
            label="Verification"
            value={verifyFilter}
            onChange={setVerifyFilter}
            options={[
              { value: 'all', label: 'All' },
              { value: 'pending', label: 'Pending' },
              { value: 'verified', label: 'Verified' },
              { value: 'rejected', label: 'Rejected' },
            ]}
          />
          <Dropdown
            label="Placement"
            value={placementFilter}
            onChange={setPlacementFilter}
            options={[
              { value: 'all', label: 'All' },
              { value: 'placed', label: 'Placed' },
              { value: 'unplaced', label: 'Unplaced' },
            ]}
          />
        </div>
      </div>

      {loading ? (
        <LoadingSkeleton rows={5} />
      ) : (
        <DataTable
          columns={columns}
          rows={students}
          onRowClick={handleInspect}
          emptyState={
            <EmptyState
              icon={Users}
              title="No students match these filters"
              description="Try clearing the search query or selecting all branches."
            />
          }
        />
      )}

      <Modal
        open={Boolean(selectedStudent)}
        onClose={() => setSelectedStudent(null)}
        title={selectedStudent ? `${selectedStudent.fullName} (${selectedStudent.rollNumber})` : ''}
        subtitle={selectedStudent?.email}
        size="md"
        footer={
          selectedStudent && (
            <>
              <Button variant="outline" onClick={() => setSelectedStudent(null)}>
                Close
              </Button>
              <Button
                variant={selectedStudent.isActive ? 'danger' : 'outline'}
                disabled={actionBusy}
                onClick={() => handleToggleActive(selectedStudent)}
              >
                {selectedStudent.isActive ? (
                  <>
                    <UserX className="h-4 w-4" />
                    Suspend Account
                  </>
                ) : (
                  <>
                    <UserCheck className="h-4 w-4" />
                    Reactivate Account
                  </>
                )}
              </Button>
              {selectedStudent.verificationStatus !== 'verified' ? (
                <Button disabled={actionBusy} onClick={() => handleVerify(selectedStudent, 'verified')}>
                  <CheckCircle2 className="h-4 w-4" />
                  Approve Academic Profile
                </Button>
              ) : (
                <Button variant="secondary" disabled={actionBusy} onClick={() => handleVerify(selectedStudent, 'pending')}>
                  <ShieldAlert className="h-4 w-4" />
                  Revert to Pending
                </Button>
              )}
            </>
          )
        }
      >
        {selectedStudent && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3 rounded-control border border-line bg-canvas p-4">
              <div>
                <p className="text-ink-muted">Department & Batch</p>
                <p className="mt-0.5 font-semibold text-ink">
                  {selectedStudent.branch} • Class of {selectedStudent.batchYear}
                </p>
              </div>
              <div>
                <p className="text-ink-muted">CGPA & Backlogs</p>
                <p className="mt-0.5 font-semibold text-ink">
                  {Number(selectedStudent.cgpa).toFixed(2)} ({selectedStudent.activeBacklogs} backlogs)
                </p>
              </div>
              <div>
                <p className="text-ink-muted">Applications / Resumes</p>
                <p className="mt-0.5 font-semibold text-ink">
                  {selectedStudent.applicationsCount ?? 0} drives • {selectedStudent.resumesCount ?? 0} resumes
                </p>
              </div>
              <div>
                <p className="text-ink-muted">Placement Status</p>
                <div className="mt-1">
                  <select
                    value={selectedStudent.placementStatus}
                    disabled={actionBusy}
                    onChange={(e) => handlePlacementChange(selectedStudent, e.target.value)}
                    className="rounded border border-line bg-surface px-2 py-1 text-xs font-medium text-ink"
                  >
                    <option value="unplaced">Unplaced</option>
                    <option value="placed">Placed</option>
                    <option value="opted_out">Opted Out</option>
                  </select>
                </div>
              </div>
            </div>

            {selectedStudent.skills?.length > 0 && (
              <div>
                <p className="mb-2 font-semibold text-ink">Technical Skills</p>
                <div className="flex flex-wrap gap-1.5">
                  {selectedStudent.skills.map((skill) => (
                    <Badge key={skill} tone="blue">
                      {skill}
                    </Badge>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>
    </AppLayout>
  );
}
