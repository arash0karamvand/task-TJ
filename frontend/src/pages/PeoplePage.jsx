import { useMemo, useState } from 'react';
import { AlertTriangle, Archive, Building2, LogOut, RefreshCw, Search, Users } from 'lucide-react';

import { usePermissions } from '@/features/auth/usePermissions';
import PersonCard from '@/features/people/components/PersonCard';
import PersonDrawer from '@/features/people/components/PersonDrawer';
import TaskDetailDrawer from '@/features/tasks/components/TaskDetailDrawer';
import TaskFormModal from '@/features/tasks/components/TaskFormModal';
import { useDepartments, useOffboardedUsers, useUsers } from '@/features/users/queries';
import { ROLE_LABELS } from '@/entities/user/model';
import { formatDualDate, formatMoment, todayISO } from '@/shared/lib/date';
import Avatar from '@/shared/ui/Avatar';
import Badge from '@/shared/ui/Badge';
import Button from '@/shared/ui/Button';
import EmptyState from '@/shared/ui/EmptyState';
import PageHeader from '@/shared/ui/PageHeader';
import Select from '@/shared/ui/Select';
import Spinner from '@/shared/ui/Spinner';

const ROLE_FILTERS = [
  { value: '', label: 'همهٔ نقش‌ها' },
  { value: 'supervisor', label: ROLE_LABELS.supervisor },
  { value: 'employee', label: ROLE_LABELS.employee },
];

export default function PeoplePage() {
  const { isManager } = usePermissions();
  const [listMode, setListMode] = useState('active');
  const [search, setSearch] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [role, setRole] = useState('');

  const [selectedUserId, setSelectedUserId] = useState(null);
  const [drawerTab, setDrawerTab] = useState('open');
  const [detailTaskId, setDetailTaskId] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [formDate, setFormDate] = useState(todayISO());

  const { data: users = [], isLoading, isFetching, isError, error, refetch } = useUsers();
  const offboardedQuery = useOffboardedUsers({ enabled: listMode === 'offboarded' });
  const { data: departments = [] } = useDepartments();

  const filtered = useMemo(() => {
    const term = search.trim().toLocaleLowerCase('fa');

    return users.filter((user) => {
      if (departmentId && String(user.department_id ?? '') !== departmentId) return false;
      if (role && user.role !== role) return false;
      if (!term) return true;
      return [user.name, user.email, user.job_title, user.department?.name]
        .filter(Boolean)
        .some((value) => String(value).toLocaleLowerCase('fa').includes(term));
    });
  }, [users, search, departmentId, role]);

  const offboarded = offboardedQuery.data ?? [];

  const totals = useMemo(
    () => ({
      people: users.length,
      open: users.reduce((sum, user) => sum + (user.counts?.open ?? 0), 0),
      overdue: users.reduce((sum, user) => sum + (user.counts?.overdue ?? 0), 0),
    }),
    [users],
  );

  const openPerson = (userId, tab = 'open') => {
    setDrawerTab(tab);
    setSelectedUserId(userId);
  };

  const refreshActive = () => {
    if (listMode === 'offboarded') offboardedQuery.refetch();
    else refetch();
  };

  if (!isManager) {
    return (
      <div className="panel">
        <EmptyState
          icon={Users}
          title="دسترسی مدیریتی لازم است"
          text="نمای افراد تیم فقط برای مدیران و مدیرعامل قابل مشاهده است."
        />
      </div>
    );
  }

  const activeLoading = listMode === 'active' ? isLoading : offboardedQuery.isLoading;
  const activeFetching = listMode === 'active' ? isFetching : offboardedQuery.isFetching;
  const activeError = listMode === 'active' ? (isError ? error : null) : offboardedQuery.isError ? offboardedQuery.error : null;

  return (
    <>
      <PageHeader
        eyebrow="سرمایهٔ انسانی"
        title="افراد تیم"
        subtitle={`${formatDualDate(todayISO())} · اعضای شاخهٔ شما و آرشیو همکاران خارج‌شده`}
        actions={
          <Button variant="secondary" size="sm" icon={RefreshCw} onClick={refreshActive} loading={activeFetching}>
            به‌روزرسانی
          </Button>
        }
      />

      <div className="segmented people-mode" role="group" aria-label="نمای افراد">
        <button
          type="button"
          className={`segmented__btn ${listMode === 'active' ? 'is-active' : ''}`}
          onClick={() => setListMode('active')}
        >
          <Users size={15} /> اعضای فعال
        </button>
        <button
          type="button"
          className={`segmented__btn ${listMode === 'offboarded' ? 'is-active' : ''}`}
          onClick={() => setListMode('offboarded')}
        >
          <LogOut size={15} /> خارج‌شده‌ها
        </button>
      </div>

      {listMode === 'active' ? (
        <>
          <div className="people-summary">
            <span className="summary-chip">
              <Users size={14} />
              {totals.people} عضو فعال
            </span>
            <span className="summary-chip summary-chip--blue">{totals.open} تسک باز</span>
            <span className={`summary-chip ${totals.overdue ? 'summary-chip--red' : ''}`}>
              <AlertTriangle size={14} />
              {totals.overdue} عقب‌افتاده
            </span>
            {isFetching && !isLoading && <Spinner />}
          </div>

          <section className="people-toolbar">
            <div className="search-box">
              <Search size={17} />
              <input
                className="input"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="جست‌وجوی نام، ایمیل یا عنوان شغلی…"
                aria-label="جست‌وجوی افراد"
              />
            </div>

            <label className="filter-field">
              <span>دپارتمان</span>
              <Select value={departmentId} onChange={(event) => setDepartmentId(event.target.value)}>
                <option value="">همهٔ دپارتمان‌ها</option>
                {departments.map((department) => (
                  <option key={department.id} value={department.id}>
                    {department.name}
                  </option>
                ))}
              </Select>
            </label>

            <label className="filter-field">
              <span>نقش</span>
              <Select value={role} onChange={(event) => setRole(event.target.value)}>
                {ROLE_FILTERS.map((option) => (
                  <option key={option.value || 'all'} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </label>
          </section>

          {activeError && (
            <div className="alert alert--error" role="alert">
              <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>{activeError?.message || 'دریافت فهرست افراد انجام نشد.'}</span>
              <button type="button" className="alert__action" onClick={() => refetch()}>
                تلاش دوباره
              </button>
            </div>
          )}

          {isLoading ? (
            <div className="people-grid">
              {Array.from({ length: 6 }).map((_, index) => (
                <span key={index} className="skeleton person-skeleton" />
              ))}
            </div>
          ) : filtered.length > 0 ? (
            <div className="people-grid">
              {filtered.map((user) => (
                <PersonCard key={user.id} user={user} onOpen={(person) => openPerson(person.id, 'open')} />
              ))}
            </div>
          ) : (
            <div className="panel">
              <EmptyState
                icon={Users}
                title="عضوی با این مشخصات پیدا نشد"
                text="جست‌وجو یا فیلترهای دپارتمان و نقش را تغییر دهید."
              />
            </div>
          )}

          <div className="people-note">
            <Building2 size={15} />
            کارت هر عضو، تعداد تسک‌های باز، عقب‌افتاده و انجام‌شدهٔ او را نشان می‌دهد؛ با کلیک روی هر عضو، تسک‌های باز و «آرشیو کارها»ی او را ببینید.
          </div>
        </>
      ) : (
        <>
          <div className="people-summary">
            <span className="summary-chip">
              <LogOut size={14} />
              {offboarded.length} نفر خارج‌شده
            </span>
            {offboardedQuery.isFetching && !offboardedQuery.isLoading && <Spinner />}
          </div>

          <div className="people-note" style={{ marginTop: 0 }}>
            <Archive size={15} />
            همکاران خارج‌شده از سازمان (یا شاخهٔ شما) در این بخش می‌مانند؛ با «مشاهدهٔ آرشیو» می‌توانید تسک‌های تمام‌شده، گزارش‌ها، خلاصه‌ها و سابقهٔ انتقال تسک‌های باز آن‌ها را ببینید.
          </div>

          {activeError && (
            <div className="alert alert--error" role="alert">
              <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>{activeError?.message || 'دریافت فهرست خارج‌شده‌ها انجام نشد.'}</span>
              <button type="button" className="alert__action" onClick={() => offboardedQuery.refetch()}>
                تلاش دوباره
              </button>
            </div>
          )}

          {offboardedQuery.isLoading ? (
            <div className="people-grid">
              {Array.from({ length: 3 }).map((_, index) => (
                <span key={index} className="skeleton person-skeleton" />
              ))}
            </div>
          ) : offboarded.length === 0 ? (
            <div className="panel">
              <EmptyState
                icon={LogOut}
                title="کسی از شاخهٔ شما خارج نشده است"
                text="وقتی همکاری از سازمان خارج شود، پرونده و آرشیو کارهای او در این بخش باقی می‌ماند."
              />
            </div>
          ) : (
            <div className="offboarded-list">
              {offboarded.map((user) => (
                <article key={user.id} className="offboarded-card">
                  <header className="user-card__head">
                    <Avatar name={user.name} />
                    <div className="user-card__identity">
                      <strong>{user.name}</strong>
                      <small>{user.job_title || user.role_label}</small>
                    </div>
                    <Badge tone="gray" dot>
                      خارج‌شده
                    </Badge>
                  </header>
                  <div className="user-card__meta">
                    {user.department?.name && <Badge tone="gray">{user.department.name}</Badge>}
                    <span className="user-card__job">
                      خروج: {user.left_at ? formatMoment(user.left_at) : '—'}
                    </span>
                    <span className="user-card__job">{user.reports_count ?? 0} گزارش در آرشیو</span>
                  </div>
                  {user.offboard_note && <p className="offboarded-card__note">توضیح: {user.offboard_note}</p>}
                  <footer className="user-card__actions">
                    <Button variant="secondary" size="sm" icon={Archive} onClick={() => openPerson(user.id, 'archive')}>
                      مشاهدهٔ آرشیو کارها
                    </Button>
                  </footer>
                </article>
              ))}
            </div>
          )}
        </>
      )}

      <PersonDrawer
        userId={selectedUserId}
        open={Boolean(selectedUserId)}
        initialTab={drawerTab}
        onClose={() => setSelectedUserId(null)}
        onOpenTask={(task) => {
          setSelectedUserId(null);
          setDetailTaskId(task.id);
        }}
      />

      <TaskDetailDrawer
        taskId={detailTaskId}
        open={Boolean(detailTaskId)}
        onClose={() => setDetailTaskId(null)}
        onEdit={(task) => {
          setDetailTaskId(null);
          setEditingTask(task);
          setFormDate(task?.due_date || todayISO());
          setFormOpen(true);
        }}
      />

      <TaskFormModal
        open={formOpen}
        task={editingTask?.id ? editingTask : null}
        defaultDate={formDate}
        onClose={() => {
          setFormOpen(false);
          setEditingTask(null);
          setSelectedUserId(null);
        }}
      />
    </>
  );
}
