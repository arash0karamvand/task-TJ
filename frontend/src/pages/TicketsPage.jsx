import { useState } from 'react';
import { AlertTriangle, FileText, MessageSquare, Plus, RefreshCw, Ticket as TicketIcon } from 'lucide-react';

import { usePermissions } from '@/features/auth/usePermissions';
import TaskDetailDrawer from '@/features/tasks/components/TaskDetailDrawer';
import TaskFormModal from '@/features/tasks/components/TaskFormModal';
import TicketDetailDrawer from '@/features/tickets/components/TicketDetailDrawer';
import TicketFormModal from '@/features/tickets/components/TicketFormModal';
import { useTickets } from '@/features/tickets/queries';
import { formatMoment, todayISO } from '@/shared/lib/date';
import Badge from '@/shared/ui/Badge';
import Button from '@/shared/ui/Button';
import EmptyState from '@/shared/ui/EmptyState';
import PageHeader from '@/shared/ui/PageHeader';
import Spinner from '@/shared/ui/Spinner';

const STATUS_TONES = { open: 'blue', answered: 'green', closed: 'gray' };

export default function TicketsPage() {
  const { isOwner } = usePermissions();
  const { data: tickets = [], isLoading, isFetching, isError, error, refetch } = useTickets();
  const [formOpen, setFormOpen] = useState(false);
  const [detailId, setDetailId] = useState(null);
  const [detailTaskId, setDetailTaskId] = useState(null);
  const [editingTask, setEditingTask] = useState(null);
  const [taskFormOpen, setTaskFormOpen] = useState(false);

  return (
    <>
      <PageHeader
        eyebrow="ارتباط داخلی"
        title="تیکت‌ها"
        subtitle="ارسال تیکت به هر بخش یا همکار و تگ‌کردن تسک‌های مرتبط"
        actions={
          <>
            <Button variant="secondary" size="sm" icon={RefreshCw} onClick={() => refetch()} loading={isFetching}>
              به‌روزرسانی
            </Button>
            <Button icon={Plus} onClick={() => setFormOpen(true)}>
              تیکت جدید
            </Button>
          </>
        }
      />

      <div className="admin-note">
        <AlertTriangle size={15} />
        {isOwner
          ? 'همهٔ کاربران می‌توانند به هر بخش یا همکار تیکت بزنند و تسک مرتبط را تگ کنند. مدیرعامل برای نظارت همهٔ تیکت‌ها را می‌بیند و می‌تواند آن‌ها را ببندد.'
          : 'همهٔ کاربران می‌توانند به هر بخش (دپارتمان) یا هر همکار فعالی تیکت بزنند و تسک‌های مرتبط را داخل تیکت تگ کنند؛ روی تسک تگ‌شده کلیک کنید تا پنجرهٔ جزئیات آن باز شود.'}
      </div>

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
            title="هنوز تیکتی وجود ندارد"
            text="با دکمهٔ «تیکت جدید» به هر بخش یا همکاری تیکت بزنید و در صورت نیاز تسک مرتبط را تگ کنید."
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
                  <strong>{ticket.subject}</strong>
                  <small>
                    {ticket.creator?.name ?? '—'} · {formatMoment(ticket.created_at)}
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
                <Badge tone={ticket.priority === 'high' ? 'danger' : ticket.priority === 'low' ? 'gray' : 'amber'}>
                  اولویت {ticket.priority_label}
                </Badge>
                <span className="report-card__meta">
                  <MessageSquare size={12} /> {ticket.replies_count ?? ticket.replies?.length ?? 0} پاسخ
                </span>
                <span className="report-card__meta">
                  گیرندگان:{' '}
                  {[
                    ...(ticket.departments ?? []).map((department) => `بخش ${department.name}`),
                    ...(ticket.recipients ?? []).map((item) => item.user?.name).filter(Boolean),
                  ].join('، ') || '—'}
                </span>
              </span>
            </button>
          ))}
        </div>
      )}

      <TicketFormModal open={formOpen} onClose={() => setFormOpen(false)} />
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
