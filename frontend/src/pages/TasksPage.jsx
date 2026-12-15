import { useDeferredValue, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  FilterX,
  Flag,
  Forward,
  ListChecks,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Trash2,
  UserRound,
} from 'lucide-react';

import { usePermissions } from '@/features/auth/usePermissions';
import { useDepartments, useUserOptions } from '@/features/users/queries';
import { PRIORITY_LIST, OPEN_STATUSES } from '@/entities/task/model';
import { roleLabel } from '@/entities/user/model';
import { faDigits, formatDualDate, todayISO } from '@/shared/lib/date';
import Avatar from '@/shared/ui/Avatar';
import Badge from '@/shared/ui/Badge';
import Button from '@/shared/ui/Button';
import ConfirmDialog from '@/shared/ui/ConfirmDialog';
import EmptyState from '@/shared/ui/EmptyState';
import PageHeader from '@/shared/ui/PageHeader';
import Select from '@/shared/ui/Select';
import Spinner from '@/shared/ui/Spinner';
import { useToast } from '@/shared/ui/Toast';
import TaskDetailDrawer from '@/features/tasks/components/TaskDetailDrawer';
import TaskFormModal from '@/features/tasks/components/TaskFormModal';
import TaskRow from '@/features/tasks/components/TaskRow';
import { useDelegatedTasks, useForceDeleteTask, useRestoreTask, useTasks, useTrashTasks } from '@/features/tasks/queries';

const STATUS_TABS = [
  { value: 'open', label: 'باز' },
  { value: 'todo', label: 'در انتظار' },
  { value: 'in_progress', label: 'در حال انجام' },
  { value: 'done', label: 'انجام‌شده' },
  { value: 'canceled', label: 'لغو‌شده' },
  { value: '', label: 'همه' },
];

const VIEWS = [
  { value: 'list', label: 'فهرست', icon: ListChecks },
  { value: 'priority', label: 'اولویت', icon: Flag },
  { value: 'assignee', label: 'افراد', icon: UserRound },
];

const DEFAULT_FILTERS = {
  status: 'open',
  priority: '',
  assignee_id: '',
  department_id: '',
  sort: 'priority',
  scope: '',
};

function FilterField({ label, children, wide = false }) {
  return (
    <label className={`filter-field ${wide ? 'filter-field--wide' : ''}`}>
      <span>{label}</span>
      {children}
    </label>
  );
}

export default function TasksPage() {
  const { isManager, isOwner, canAssignTo } = usePermissions();
  const toast = useToast();
  const [board, setBoard] = useState('active');
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [view, setView] = useState('list');

  const [formOpen, setFormOpen] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [defaultDate, setDefaultDate] = useState(todayISO());
  const [detailTaskId, setDetailTaskId] = useState(null);
  const [confirmTrash, setConfirmTrash] = useState(null);

  const { data: userOptions = [] } = useUserOptions({ enabled: isManager });
  const users = useMemo(
    () => userOptions.filter((candidate) => candidate.is_active !== false && (isOwner || canAssignTo(candidate))),
    [userOptions, isOwner, canAssignTo],
  );
  const { data: departments = [] } = useDepartments();

  const queryFilters = useMemo(() => {
    const next = { ...filters };
    const term = deferredSearch.trim();
    if (term) next.q = term;
    else delete next.q;
    if (!next.priority) delete next.priority;
    if (!next.assignee_id) delete next.assignee_id;
    if (!next.department_id) delete next.department_id;
    if (!next.scope) delete next.scope;
    return next;
  }, [filters, deferredSearch]);

  const { data: tasks = [], isLoading, isFetching, isError, error, refetch } = useTasks(queryFilters);
  const delegatedQuery = useDelegatedTasks(board === 'delegated');
  const trashQuery = useTrashTasks(board === 'trash' && isOwner);
  const restoreTask = useRestoreTask();
  const forceDeleteTask = useForceDeleteTask();

  const summary = useMemo(
    () => ({
      total: tasks.length,
      open: tasks.filter((task) => OPEN_STATUSES.includes(task.status)).length,
      overdue: tasks.filter((task) => task.is_overdue).length,
      done: tasks.filter((task) => task.status === 'done').length,
    }),
    [tasks],
  );

  const groups = useMemo(() => {
    if (view === 'priority') {
      return PRIORITY_LIST.map((priority) => ({
        key: priority.value,
        title: `اولویت ${priority.label}`,
        tone: priority.tone,
        tasks: tasks.filter((task) => task.priority === priority.value),
      })).filter((group) => group.tasks.length > 0);
    }

    if (view === 'assignee') {
      const map = new Map();
      tasks.forEach((task) => {
        const key = task.assignee?.id ?? 'unassigned';
        if (!map.has(key)) {
          map.set(key, {
            key,
            user: task.assignee ?? null,
            tasks: [],
          });
        }
        map.get(key).tasks.push(task);
      });

      return [...map.values()].sort((a, b) => {
        if (!a.user) return 1;
        if (!b.user) return -1;
        return b.tasks.length - a.tasks.length || a.user.name.localeCompare(b.user.name, 'fa');
      });
    }

    return null;
  }, [view, tasks]);

  const hasActiveFilters =
    Boolean(search.trim()) ||
    filters.status !== DEFAULT_FILTERS.status ||
    Boolean(filters.priority) ||
    Boolean(filters.assignee_id) ||
    Boolean(filters.department_id) ||
    Boolean(filters.scope) ||
    filters.sort !== DEFAULT_FILTERS.sort;

  const activeFilterCount =
    ['priority', 'assignee_id', 'department_id', 'scope'].filter((field) => Boolean(filters[field])).length +
    (filters.sort !== DEFAULT_FILTERS.sort ? 1 : 0);

  const updateFilter = (field) => (event) => {
    const value = event?.target ? event.target.value : event;
    setFilters((current) => ({ ...current, [field]: value }));
  };

  const resetFilters = () => {
    setSearch('');
    setFilters(DEFAULT_FILTERS);
  };

  const openCreate = (date = todayISO()) => {
    setEditingTask(null);
    setDefaultDate(date);
    setFormOpen(true);
  };

  const openEdit = (task) => {
    setDetailTaskId(null);
    setEditingTask(task);
    setDefaultDate(task?.due_date || todayISO());
    setFormOpen(true);
  };

  const handleRestore = async (task) => {
    try {
      await restoreTask.mutateAsync(task.id);
      toast.success('تسک بازیابی شد و به فهرست فعال بازگشت.');
    } catch (requestError) {
      toast.error(requestError.message || 'بازیابی تسک انجام نشد.');
    }
  };

  const handleForceDelete = async () => {
    if (!confirmTrash) return;
    try {
      await forceDeleteTask.mutateAsync(confirmTrash.id);
      toast.success('تسک برای همیشه حذف شد.');
      setConfirmTrash(null);
    } catch (requestError) {
      toast.error(requestError.message || 'حذف قطعی انجام نشد.');
    }
  };

  const boardTabs = [
    { value: 'active', label: 'تسک‌های فعال', icon: ListChecks },
    { value: 'delegated', label: 'واگذارشده‌ها', icon: Forward },
    ...(isOwner ? [{ value: 'trash', label: 'سطل زباله', icon: Trash2 }] : []),
  ];

  return (
    <>
      <PageHeader
        eyebrow="مدیریت کار"
        title={isManager ? 'تسک‌های سازمان' : 'تسک‌های من و دپارتمان'}
        subtitle={`${formatDualDate(todayISO())} · ${board === 'active' ? `${summary.total} تسک در نمای فعلی` : board === 'delegated' ? 'تاریخچهٔ واگذاری‌ها' : 'حذف‌شده‌ها'}`}
        actions={
          <>
            <Button variant="secondary" size="sm" icon={RefreshCw} onClick={() => refetch()} loading={isFetching}>
              به‌روزرسانی
            </Button>
            <Button icon={Plus} onClick={() => openCreate()}>
              تسک جدید
            </Button>
          </>
        }
      />

      <div className="admin-tabs board-tabs" role="tablist" aria-label="نمای تسک‌ها">
        {boardTabs.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.value}
              type="button"
              role="tab"
              aria-selected={board === item.value}
              className={`admin-tab ${board === item.value ? 'is-active' : ''}`}
              onClick={() => setBoard(item.value)}
            >
              <Icon size={16} />
              {item.label}
            </button>
          );
        })}
      </div>

      {board === 'active' && (
        <>
          <section className={`task-filters ${filtersOpen ? 'is-filters-open' : ''}`}>
            <div className="task-filters__top">
              <div className="search-box">
                <Search size={17} />
                <input
                  className="input"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="جست‌وجو در عنوان و توضیحات تسک…"
                  aria-label="جست‌وجوی تسک"
                />
                {search && (
                  <button type="button" className="search-box__clear" onClick={() => setSearch('')} aria-label="پاک‌کردن جست‌وجو">
                    ×
                  </button>
                )}
              </div>

              {isManager && (
                <div className="segmented" role="group" aria-label="نوع نمایش">
                  {VIEWS.map((option) => {
                    const Icon = option.icon;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        className={`segmented__btn ${view === option.value ? 'is-active' : ''}`}
                        onClick={() => setView(option.value)}
                      >
                        <Icon size={15} />
                        {option.label}
                      </button>
                    );
                  })}
                </div>
              )}

              <button
                type="button"
                className={`filters-toggle ${filtersOpen ? 'is-open' : ''}`}
                onClick={() => setFiltersOpen((current) => !current)}
                aria-expanded={filtersOpen}
                aria-controls="task-filter-fields"
              >
                <SlidersHorizontal size={16} />
                فیلترها
                {activeFilterCount > 0 && <span className="filters-toggle__count">{faDigits(activeFilterCount)}</span>}
              </button>
            </div>

            <div className="status-tabs" role="tablist" aria-label="وضعیت تسک">
              {STATUS_TABS.map((tab) => (
                <button
                  key={tab.value || 'all'}
                  type="button"
                  className={`status-tab ${filters.status === tab.value ? 'is-active' : ''}`}
                  onClick={() => updateFilter('status')(tab.value)}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="task-filters__row" id="task-filter-fields">
              <FilterField label="اولویت">
                <Select value={filters.priority} onChange={updateFilter('priority')}>
                  <option value="">همهٔ اولویت‌ها</option>
                  {PRIORITY_LIST.map((priority) => (
                    <option key={priority.value} value={priority.value}>
                      {priority.label}
                    </option>
                  ))}
                </Select>
              </FilterField>

              {isManager && (
                <FilterField label="مسئول">
                  <Select value={filters.assignee_id} onChange={updateFilter('assignee_id')}>
                    <option value="">همهٔ افراد</option>
                    {users.map((candidate) => (
                      <option key={candidate.id} value={candidate.id}>
                        {candidate.name}
                      </option>
                    ))}
                  </Select>
                </FilterField>
              )}

              {isManager && (
                <FilterField label="دپارتمان">
                  <Select value={filters.department_id} onChange={updateFilter('department_id')}>
                    <option value="">همهٔ دپارتمان‌ها</option>
                    {departments.map((department) => (
                      <option key={department.id} value={department.id}>
                        {department.name}
                      </option>
                    ))}
                  </Select>
                </FilterField>
              )}

              <FilterField label="مرتب‌سازی">
                <Select value={filters.sort} onChange={updateFilter('sort')}>
                  <option value="priority">اولویت</option>
                  <option value="due_date">سررسید</option>
                  <option value="created_at">تازه‌ترین</option>
                </Select>
              </FilterField>

              {isManager && (
                <FilterField label="دامنه" wide>
                  <Select value={filters.scope} onChange={updateFilter('scope')}>
                    <option value="">کل سازمان</option>
                    <option value="mine">تسک‌های من</option>
                    <option value="department">هم‌دپارتمانی‌ها</option>
                    <option value="shared">اشتراکی با من</option>
                  </Select>
                </FilterField>
              )}

              <Button variant="ghost" size="sm" icon={FilterX} onClick={resetFilters} disabled={!hasActiveFilters}>
                پاک‌کردن
              </Button>
            </div>
          </section>

          <div className="task-summary">
            <span className="summary-chip">
              <ListChecks size={14} />
              {summary.total} تسک
            </span>
            <span className="summary-chip summary-chip--blue">
              <CalendarClock size={14} />
              {summary.open} باز
            </span>
            <span className={`summary-chip ${summary.overdue ? 'summary-chip--red' : ''}`}>
              <AlertTriangle size={14} />
              {summary.overdue} عقب‌افتاده
            </span>
            <span className="summary-chip summary-chip--green">
              <CheckCircle2 size={14} />
              {summary.done} انجام‌شده
            </span>
            {isFetching && !isLoading && <Spinner />}
          </div>

          {isError && (
            <div className="alert alert--error" role="alert">
              <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>{error?.message || 'دریافت تسک‌ها انجام نشد.'}</span>
              <button type="button" className="alert__action" onClick={() => refetch()}>
                تلاش دوباره
              </button>
            </div>
          )}

          {isLoading ? (
            <div className="task-skeleton-list">
              {Array.from({ length: 5 }).map((_, index) => (
                <span key={index} className="skeleton task-skeleton" />
              ))}
            </div>
          ) : tasks.length === 0 ? (
            <div className="panel">
              <EmptyState
                icon={ListChecks}
                title="تسکی با این فیلترها پیدا نشد"
                text="فیلترها را تغییر دهید یا یک تسک تازه برای تیم ثبت کنید."
                action={
                  <Button size="sm" icon={Plus} onClick={() => openCreate()}>
                    ثبت تسک جدید
                  </Button>
                }
              />
            </div>
          ) : view === 'list' || !isManager ? (
            <div className="task-list">
              {tasks.map((task) => (
                <TaskRow key={task.id} task={task} onOpen={(item) => setDetailTaskId(item.id)} />
              ))}
            </div>
          ) : (
            <div className="task-groups">
              {groups.map((group) => (
                <section key={group.key} className="task-group">
                  <header className="task-group__head">
                    {view === 'priority' ? (
                      <>
                        <span className={`priority-dot priority-dot--${group.tone === 'danger' ? 'urgent' : group.key}`} />
                        <h2>{group.title}</h2>
                        <Badge tone={group.tone}>{group.tasks.length} تسک</Badge>
                      </>
                    ) : (
                      <>
                        <Avatar name={group.user?.name ?? '؟'} size="sm" />
                        <div className="task-group__person">
                          <h2>{group.user?.name ?? 'بدون مسئول'}</h2>
                          <small>{group.user ? group.user.job_title || roleLabel(group.user.role) : 'در انتظار تخصیص'}</small>
                        </div>
                        <Badge tone="gray">{group.tasks.length} تسک</Badge>
                        {group.user?.department?.name && <span className="task-group__dept">{group.user.department.name}</span>}
                      </>
                    )}
                  </header>

                  <div className="task-list">
                    {group.tasks.map((task) => (
                      <TaskRow key={task.id} task={task} onOpen={(item) => setDetailTaskId(item.id)} compact />
                    ))}
                  </div>
                </section>
              ))}

              {view === 'priority' && tasks.some((task) => task.visibility === 'private') && (
                <p className="task-visibility-note">
                  <Lock size={13} />
                  تسک‌های محرمانه فقط برای مسئول، سازنده و مدیران نمایش داده می‌شوند.
                </p>
              )}
            </div>
          )}
        </>
      )}

      {board === 'delegated' && (
        <section className="history-panel">
          <div className="history-panel__hint">
            <Forward size={15} />
            نسخه‌های خط‌خوردهٔ تسک‌هایی که شما واگذار کرده‌اید (سافت‌دیلیت‌شده). تسک فعال جدید برای گیرنده ساخته شده است.
            {isOwner && ' مدیرعامل همهٔ واگذاری‌های سازمان را می‌بیند.'}
          </div>

          {delegatedQuery.isLoading ? (
            <div className="task-skeleton-list">
              {Array.from({ length: 3 }).map((_, index) => (
                <span key={index} className="skeleton task-skeleton" />
              ))}
            </div>
          ) : (delegatedQuery.data ?? []).length === 0 ? (
            <div className="panel">
              <EmptyState
                icon={Forward}
                title="هنوز تسکی واگذار نکرده‌اید"
                text="برای واگذاری، تسک را باز کنید و از دکمهٔ «واگذاری» استفاده کنید."
              />
            </div>
          ) : (
            <div className="task-list">
              {delegatedQuery.data.map((task) => (
                <TaskRow key={task.id} task={task} interactive={false} />
              ))}
            </div>
          )}
        </section>
      )}

      {board === 'trash' && isOwner && (
        <section className="history-panel">
          <div className="history-panel__hint">
            <Trash2 size={15} />
            سطل زباله فقط در اختیار مدیرعامل است؛ تسک‌های حذف‌شده و واگذارشده را می‌توانید بازیابی یا برای همیشه حذف کنید.
          </div>

          {trashQuery.isLoading ? (
            <div className="task-skeleton-list">
              {Array.from({ length: 3 }).map((_, index) => (
                <span key={index} className="skeleton task-skeleton" />
              ))}
            </div>
          ) : (trashQuery.data ?? []).length === 0 ? (
            <div className="panel">
              <EmptyState
                icon={Trash2}
                title="سطل زباله خالی است"
                text="تسک‌های حذف‌شده یا واگذارشده در این بخش نگهداری می‌شوند."
              />
            </div>
          ) : (
            <div className="task-list">
              {trashQuery.data.map((task) => (
                <div key={task.id} className="history-row">
                  <TaskRow task={task} interactive={false} />
                  <div className="history-row__actions">
                    <Button
                      variant="secondary"
                      size="sm"
                      icon={RotateCcw}
                      loading={restoreTask.isPending && Number(restoreTask.variables) === task.id}
                      onClick={() => handleRestore(task)}
                    >
                      بازیابی
                    </Button>
                    <Button variant="danger" size="sm" icon={Trash2} onClick={() => setConfirmTrash(task)}>
                      حذف قطعی
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      <TaskDetailDrawer
        taskId={detailTaskId}
        open={Boolean(detailTaskId)}
        onClose={() => setDetailTaskId(null)}
        onEdit={openEdit}
      />

      <TaskFormModal
        open={formOpen}
        task={editingTask}
        defaultDate={defaultDate}
        onClose={() => {
          setFormOpen(false);
          setEditingTask(null);
        }}
        onSaved={(saved) => {
          if (!editingTask && saved?.id) setDetailTaskId(saved.id);
        }}
      />

      <ConfirmDialog
        open={Boolean(confirmTrash)}
        onClose={() => setConfirmTrash(null)}
        onConfirm={handleForceDelete}
        loading={forceDeleteTask.isPending}
        title="حذف قطعی تسک"
        message={`تسک «${confirmTrash?.title ?? ''}» برای همیشه حذف می‌شود و قابل بازگشت نیست. ادامه می‌دهید؟`}
        confirmLabel="حذف قطعی"
      />
    </>
  );
}
