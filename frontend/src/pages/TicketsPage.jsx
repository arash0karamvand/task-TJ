import { useMemo, useState } from 'react';
import { AlertTriangle, FileText, MessageSquare, Plus, RefreshCw, Search, ShieldCheck, Ticket as TicketIcon, X } from 'lucide-react';

import { usePermissions } from '@/features/auth/usePermissions';
import TaskDetailDrawer from '@/features/tasks/components/TaskDetailDrawer';
import TaskFormModal from '@/features/tasks/components/TaskFormModal';
import TicketDetailDrawer from '@/features/tickets/components/TicketDetailDrawer';
import TicketDomainsModal from '@/features/tickets/components/TicketDomainsModal';
import TicketFormModal from '@/features/tickets/components/TicketFormModal';
import { useTickets } from '@/features/tickets/queries';
import { useDepartments } from '@/features/users/queries';
import { formatDualDate, formatMoment, todayISO } from '@/shared/lib/date';
import Badge from '@/shared/ui/Badge';
import Button from '@/shared/ui/Button';
import EmptyState from '@/shared/ui/EmptyState';
import PageHeader from '@/shared/ui/PageHeader';
import Select from '@/shared/ui/Select';
import Spinner from '@/shared/ui/Spinner';

const STATUS_TONES = { open: 'blue', in_progress: 'amber', answered: 'green', closed: 'gray' };
const PRIORITY_TONES = { urgent: 'danger', high: 'danger', medium: 'amber', low: 'gray' };

const EMPTY_FILTERS = {
  q: '',
  status: '',
  priority: '',
  category: '',
  department_id: '',
  unread: false,
  sort: 'latest',
};

export default function TicketsPage() {
  const { isOwner } = usePermissions();
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [searchDraft, setSearchDraft] = useState('');
  const { data: tickets = [], isLoading, isFetching, isError, error, refetch } = useTickets(filters);
  const { data: departments = [] } = useDepartments();
  const [formOpen, setFormOpen] = useState(false);
  const [domainsOpen, setDomainsOpen] = useState(false);
  const [detailId, setDetailId] = useState(null);
  const [detailTaskId, setDetailTaskId] = useState(null);
  const [editingTask, setEditingTask] = useState(null);
  const [taskFormOpen, setTaskFormOpen] = useState(false);

  const activeFilterCount = useMemo(
    () => Object.entries(filters).filter(([key, value]) => {
      if (key === 'sort') return false;
      return value !== '' && value !== false && value !== EMPTY_FILTERS[key];
    }).length,
    [filters],
  );

  const setFilter = (key, value) => setFilters((current) => ({ ...current, [key]: value }));

  const applySearch = (event) => {
    event.preventDefault();
    setFilter('q', searchDraft.trim());
  };

  const clearFilters = () => {
    setFilters(EMPTY_FILTERS);
    setSearchDraft('');
  };

  return (
    <>
      <PageHeader
        eyebrow="ارتباط داخلی"
        title="تیکت‌ها"
        subtitle="ارسال تیکت بر اساس دامنهٔ مجاز، پیگیری، پاس‌دادن در همهٔ مراحل و تگ‌کردن تسک‌های مرتبط"
        actions={
          <>
            <Button variant="secondary" size="sm" icon={RefreshCw} onClick={() => refetch()} loading={isFetching}>
              به‌روزرسانی
            </Button>
            {isOwner && (
              <Button variant="secondary" size="sm" icon={ShieldCheck} onClick={() => setDomainsOpen(true)}>
                دامنه‌های تیکت
              </Button>
            )}
            <Button icon={Plus} onClick={() => setFormOpen(true)}>
              تیکت جدید
            </Button>
          </>
        }
      />

      <div className="admin-note">
        <AlertTriangle size={15} />
        {isOwner
          ? 'شما به‌عنوان مدیرعامل به همهٔ دپارتمان‌ها و کاربران دسترسی دارید و می‌توانید دامنه‌های تیکت را تعریف و به نقش‌ها/کاربران تخصیص دهید. مدیرعامل همهٔ تیکت‌ها را می‌بیند.'
          : 'مقصدهای قابل انتخاب تیکت بر اساس دامنه‌های تخصیص‌یافته به نقش یا حساب شما تعیین می‌شود. پس از ایجاد، تیکت را می‌توانید در هر مرحله به هر فرد یا دپارتمانی پاس دهید.'}
      </div>

      <form className="panel ticket-filters" onSubmit={applySearch}>
        <div className="ticket-filters__search search-box">
          <Search size={16} />
          <input
            className="input"
            value={searchDraft}
            onChange={(event) => setSearchDraft(event.target.value)}
            placeholder="جست‌وجو در موضوع، متن یا کد تیکت…"
            aria-label="جست‌وجوی تیکت"
          />
          <Button type="submit" size="sm" variant="secondary">جست‌وجو</Button>
        </div>
        <div className="ticket-filters__row">
          <label className="filter-field">
            <span>وضعیت</span>
            <Select value={filters.status} onChange={(event) => setFilter('status', event.target.value)}>
              <option value="">همه</option>
              <option value="open">باز</option>
              <option value="in_progress">در حال بررسی</option>
              <option value="answered">پاسخ داده شده</option>
              <option value="closed">بسته شده</option>
            </Select>
          </label>
          <label className="filter-field">
            <span>اولویت</span>
            <Select value={filters.priority} onChange={(event) => setFilter('priority', event.target.value)}>
              <option value="">همه</option>
              <option value="urgent">فوری</option>
              <option value="high">بالا</option>
              <option value="medium">متوسط</option>
              <option value="low">پایین</option>
            </Select>
          </label>
          <label className="filter-field">
            <span>دسته</span>
            <Select value={filters.category} onChange={(event) => setFilter('category', event.target.value)}>
              <option value="">همه</option>
              <option value="financial">مالی</option>
              <option value="sales">فروش</option>
              <option value="warehouse">انبار</option>
              <option value="technical">فنی</option>
              <option value="administrative">اداری</option>
              <option value="other">سایر</option>
            </Select>
          </label>
          <label className="filter-field">
            <span>دپارتمان مقصد</span>
            <Select value={filters.department_id} onChange={(event) => setFilter('department_id', event.target.value)}>
              <option value="">همه</option>
              {departments.map((department) => (
                <option key={department.id} value={department.id}>{department.name}</option>
              ))}
            </Select>
          </label>
          <label className="filter-field">
            <span>مرتب‌سازی</span>
            <Select value={filters.sort} onChange={(event) => setFilter('sort', event.target.value)}>
              <option value="latest">جدیدترین</option>
              <option value="oldest">قدیمی‌ترین</option>
              <option value="priority">بالاترین اولویت</option>
            </Select>
          </label>
          <label className="pick-option ticket-filters__unread">
            <input
              type="checkbox"
              checked={filters.unread}
              onChange={(event) => setFilter('unread', event.target.checked)}
            />
            <span className="u-grow"><strong>فقط خوانده‌نشده‌ها</strong></span>
          </label>
        </div>
        {activeFilterCount > 0 && (
          <div className="ticket-filters__actions">
            <span className="u-dim u-small">{activeFilterCount} فیلتر فعال</span>
            <Button type="button" size="sm" variant="ghost" icon={X} onClick={clearFilters}>
              حذف فیلترها
            </Button>
          </div>
        )}
      </form>

      {isError && (
        <div className="alert alert--error" role="alert" style={{ marginTop: 12 }}>
          <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
          <span>{error?.message || 'دریافت تیکت‌ها انجام نشد.'}</span>
          <button type="button" className="alert__action" onClick={() => refetch()}>
            تلاش دوباره
          </button>
        </div>
      )}

      <div className="reports-summary">
        <span className="summary-chip">
          <TicketIcon size={14} />
          {tickets.length} تیکت
        </span>
        <span className="summary-chip summary-chip--blue">
          {tickets.filter((ticket) => ticket.status === 'open').length} باز
        </span>
        <span className="summary-chip summary-chip--amber">
          {tickets.filter((ticket) => ticket.status === 'in_progress').length} در حال بررسی
        </span>
        <span className="summary-chip summary-chip--green">
          {tickets.filter((ticket) => ticket.status === 'answered').length} پاسخ داده شده
        </span>
        {isFetching && !isLoading && <Spinner />}
      </div>

      {isLoading ? (
        <div className="task-skeleton-list">
          {Array.from({ length: 3 }).map((_, index) => (
            <span key={index} className="skeleton report-skeleton" />
          ))}
        </div>
      ) : tickets.length === 0 ? (
        <div className="panel">
          <EmptyState
            icon={TicketIcon}
            title="تیکتی با این فیلترها وجود ندارد"
            text="با دکمهٔ «تیکت جدید» تیکت بزنید یا فیلترها را پاک کنید."
            action={
              <Button size="sm" icon={Plus} onClick={() => setFormOpen(true)}>
                تیکت جدید
              </Button>
            }
          />
        </div>
      ) : (
        <div className="reports-list">
          {tickets.map((ticket) => (
            <button key={ticket.id} type="button" className="report-card ticket-card" onClick={() => setDetailId(ticket.id)}>
              <span className="report-card__head">
                <span className={`report-card__icon report-card__icon--${ticket.status === 'closed' ? 'gray' : ticket.status === 'answered' ? 'green' : 'blue'}`}>
                  <TicketIcon size={18} />
                </span>
                <span className="report-card__title">
                  <strong>
                    {ticket.code && <span className="ticket-code">{ticket.code}</span>} {ticket.subject}
                  </strong>
                  <small>
                    {ticket.creator?.name ?? '—'} · {formatMoment(ticket.created_at)}
                    {ticket.due_date ? ` · مهلت: ${formatDualDate(ticket.due_date)}` : ''}
                  </small>
                </span>
                <span className="report-card__date">{formatMoment(ticket.updated_at)}</span>
              </span>
              <span className="report-card__preview">{ticket.body}</span>
              {(ticket.tasks ?? []).length > 0 && (
                <span className="ticket-card__tasks">
                  {(ticket.tasks ?? []).slice(0, 3).map((task) => (
                    <span key={task.id} className="ticket-task-chip">
                      <FileText size={12} /> {task.title}
                    </span>
                  ))}
                  {(ticket.tasks ?? []).length > 3 && <span className="ticket-task-chip">+{(ticket.tasks.length - 3)}</span>}
                </span>
              )}
              <span className="report-card__foot">
                <Badge tone={STATUS_TONES[ticket.status] ?? 'gray'} dot>
                  {ticket.status_label}
                </Badge>
                <Badge tone="gray">{ticket.category_label}</Badge>
                <Badge tone={PRIORITY_TONES[ticket.priority] ?? 'amber'}>
                  اولویت {ticket.priority_label}
                </Badge>
                {ticket.scope === 'all' && <Badge tone="amber">همه کاربران</Badge>}
                <span className="report-card__meta">
                  <MessageSquare size={12} /> {ticket.replies_count ?? ticket.replies?.length ?? 0} پاسخ
                </span>
                <span className="report-card__meta">
                  گیرندگان:{' '}
                  {[
                    ...(ticket.departments ?? []).map((department) => `بخش ${department.name}`),
                    ...(ticket.recipients ?? []).map((item) => item.user?.name).filter(Boolean).slice(0, 3),
                  ].join('، ') || '—'}
                </span>
              </span>
            </button>
          ))}
        </div>
      )}

      <TicketFormModal open={formOpen} onClose={() => setFormOpen(false)} />
      <TicketDomainsModal open={domainsOpen} onClose={() => setDomainsOpen(false)} />
      <TicketDetailDrawer
        ticketId={detailId}
        open={Boolean(detailId)}
        onClose={() => setDetailId(null)}
        onOpenTask={(taskId) => setDetailTaskId(taskId)}
      />
      <TaskDetailDrawer
        taskId={detailTaskId}
        open={Boolean(detailTaskId)}
        onClose={() => setDetailTaskId(null)}
        onEdit={(task) => {
          setDetailTaskId(null);
          setEditingTask(task);
          setTaskFormOpen(true);
        }}
      />
      <TaskFormModal
        open={taskFormOpen}
        task={editingTask}
        defaultDate={editingTask?.due_date || todayISO()}
        onClose={() => {
          setTaskFormOpen(false);
          setEditingTask(null);
        }}
      />
    </>
  );
}
