import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpLeft,
  FileCheck2,
  FilePlus2,
  FileText,
  Inbox,
  Lock,
  Plus,
  RefreshCw,
  UserRound,
} from 'lucide-react';

import { useAuth } from '@/features/auth/AuthContext';
import { usePermissions } from '@/features/auth/usePermissions';
import ReportDetailDrawer from '@/features/reports/components/ReportDetailDrawer';
import TaskDetailDrawer from '@/features/tasks/components/TaskDetailDrawer';
import TaskFormModal from '@/features/tasks/components/TaskFormModal';
import ReportFormModal from '@/features/reports/components/ReportFormModal';
import SummaryDetailDrawer from '@/features/reports/components/SummaryDetailDrawer';
import SummaryFormModal from '@/features/reports/components/SummaryFormModal';
import { useReportSummaries, useReports } from '@/features/reports/queries';
import { formatDualShort, formatMoment, todayISO } from '@/shared/lib/date';
import Badge from '@/shared/ui/Badge';
import Button from '@/shared/ui/Button';
import EmptyState from '@/shared/ui/EmptyState';
import PageHeader from '@/shared/ui/PageHeader';
import Spinner from '@/shared/ui/Spinner';

export default function ReportsPage() {
  const { user } = useAuth();
  const { isOwner, isSupervisor, isManager } = usePermissions();

  const [searchParams] = useSearchParams();
  const requestedBox = searchParams.get('box');
  const [tab, setTab] = useState(() => {
    if (requestedBox === 'inbox') return 'inbox';
    if (requestedBox === 'summaries' && isManager) return 'summaries';
    return isOwner ? 'summaries' : 'mine';
  });

  useEffect(() => {
    if (requestedBox === 'inbox') setTab('inbox');
    if (requestedBox === 'summaries' && isManager) setTab('summaries');
  }, [requestedBox, isManager]);
  const [formOpen, setFormOpen] = useState(false);
  const [detailId, setDetailId] = useState(null);
  const [summaryFormOpen, setSummaryFormOpen] = useState(false);
  const [summaryId, setSummaryId] = useState(null);
  const [detailTaskId, setDetailTaskId] = useState(null);
  const [editingTask, setEditingTask] = useState(null);
  const [taskFormOpen, setTaskFormOpen] = useState(false);

  const mineQuery = useReports('mine', { enabled: tab === 'mine' });
  const inboxQuery = useReports('inbox', { enabled: tab === 'inbox' });
  const summariesQuery = useReportSummaries({ enabled: tab === 'summaries' && isManager });

  const activeQuery = tab === 'mine' ? mineQuery : tab === 'inbox' ? inboxQuery : summariesQuery;
  const { data: items = [], isLoading, isFetching, isError, error, refetch } = activeQuery;

  const tabs = useMemo(
    () => [
      { value: 'mine', label: 'گزارش‌های من', icon: ArrowUpLeft },
      { value: 'inbox', label: 'دریافتی‌ها', icon: ArrowDownLeft },
      ...(isManager
        ? [{ value: 'summaries', label: isSupervisor ? 'خلاصه‌های من' : 'خلاصه‌های مدیران', icon: FileCheck2 }]
        : []),
    ],
    [isManager, isSupervisor],
  );

  const openCreate = () => {
    if (tab === 'summaries') setSummaryFormOpen(true);
    else setFormOpen(true);
  };

  const showCreate = tab === 'summaries' ? isSupervisor : !isOwner;

  return (
    <>
      <PageHeader
        eyebrow="گزارش‌دهی"
        title="گزارش‌ها و خلاصه‌ها"
        subtitle={`${isOwner ? 'شفافیت کامل گزارش‌های سازمان' : 'ارسال گزارش به مدیر و مدیرعامل'}`}
        actions={
          <>
            <Button variant="secondary" size="sm" icon={RefreshCw} onClick={() => refetch()} loading={isFetching}>
              به‌روزرسانی
            </Button>
            {showCreate && (
              <Button icon={tab === 'summaries' ? FileCheck2 : Plus} onClick={openCreate}>
                {tab === 'summaries' ? 'خلاصه جدید' : 'گزارش جدید'}
              </Button>
            )}
          </>
        }
      />

      <div className="admin-tabs" role="tablist" aria-label="بخش گزارش‌ها">
        {tabs.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.value}
              type="button"
              role="tab"
              aria-selected={tab === item.value}
              className={`admin-tab ${tab === item.value ? 'is-active' : ''}`}
              onClick={() => setTab(item.value)}
            >
              <Icon size={16} />
              {item.label}
            </button>
          );
        })}
      </div>

      <div className="admin-note reports-note">
        <Lock size={15} />
        {tab === 'mine' && !isOwner && (
          <span>
            مسیر ۱: گزارش فقط به مدیر مستقیم می‌رسد و مدیر آن را در خلاصه به مدیرعامل می‌فرستد. مسیر ۲: هم‌زمان برای مدیر و مدیرعامل. مسیر ۳ (فقط مدیرعامل): فقط با ارجاع تسک از سوی مدیرعامل یا مجوز ارسال مستقیم فعال است.
          </span>
        )}
        {tab === 'mine' && isOwner && <span>شما به‌عنوان مدیرعامل گزارش ارسال نمی‌کنید؛ گزارش‌های مستقیم در «دریافتی‌ها» و متن خام گزارش‌های خلاصه‌شده در «خلاصه‌های مدیران» است.</span>}
        {tab === 'inbox' && <span>گزارش‌های ارسال‌شده مستقیم به شما (مسیر «مدیر و مدیرعامل» و «فقط مدیرعامل»). گزارش‌های مسیر ۱ ابتدا نزد مدیر خلاصه می‌شوند.</span>}
        {tab === 'summaries' && (
          <span>
            {isSupervisor
              ? 'گزارش‌های دریافتی را انتخاب کنید، متن خلاصه را ویرایش و برای مدیرعامل ارسال کنید.'
              : 'خلاصه‌های ارسالی مدیران همراه متن خام گزارش‌های پیوست‌شده برای شفافیت کامل مدیرعامل.'}
          </span>
        )}
      </div>

      {isError && (
        <div className="alert alert--error" role="alert" style={{ marginTop: 12 }}>
          <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
          <span>{error?.message || 'دریافت گزارش‌ها انجام نشد.'}</span>
          <button type="button" className="alert__action" onClick={() => refetch()}>
            تلاش دوباره
          </button>
        </div>
      )}

      <div className="reports-summary">
        <span className="summary-chip">
          <FileText size={14} />
          {items.length} مورد در این بخش
        </span>
        {isFetching && !isLoading && <Spinner />}
      </div>

      {isLoading ? (
        <div className="task-skeleton-list">
          {Array.from({ length: 4 }).map((_, index) => (
            <span key={index} className="skeleton report-skeleton" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="panel">
          <EmptyState
            icon={tab === 'summaries' ? FileCheck2 : tab === 'inbox' ? Inbox : FileText}
            title={
              tab === 'summaries'
                ? isSupervisor
                  ? 'هنوز خلاصه‌ای ارسال نکرده‌اید'
                  : 'هنوز خلاصه‌ای از مدیران نرسیده است'
                : tab === 'inbox'
                  ? 'گزارشی دریافت نکرده‌اید'
                  : 'هنوز گزارشی ثبت نکرده‌اید'
            }
            text={
              tab === 'summaries'
                ? isSupervisor
                  ? 'گزارش‌های دریافتی را انتخاب کنید و اولین خلاصه را برای مدیرعامل بفرستید.'
                  : 'با ارسال خلاصه از سوی مدیران، متن خلاصه و گزارش‌های خام پیوست در این بخش نمایش داده می‌شود.'
                : 'با دکمهٔ «گزارش جدید» اولین گزارش را ثبت کنید.'
            }
            action={
              showCreate ? (
                <Button size="sm" icon={tab === 'summaries' ? FileCheck2 : FilePlus2} onClick={openCreate}>
                  {tab === 'summaries' ? 'خلاصه جدید' : 'گزارش جدید'}
                </Button>
              ) : null
            }
          />
        </div>
      ) : tab === 'summaries' ? (
        <div className="reports-list">
          {items.map((summary) => (
            <button key={summary.id} type="button" className="report-card summary-card" onClick={() => setSummaryId(summary.id)}>
              <span className="report-card__head">
                <span className="report-card__icon report-card__icon--green">
                  <FileCheck2 size={18} />
                </span>
                <span className="report-card__title">
                  <strong>{summary.title}</strong>
                  <small>
                    مدیر: {summary.manager?.name ?? '—'} · {summary.reports_count ?? summary.reports?.length ?? 0} گزارش پیوست
                  </small>
                </span>
                <span className="report-card__date">{formatMoment(summary.created_at)}</span>
              </span>
              <span className="report-card__preview">{summary.body}</span>
              <span className="report-card__foot">
                <Badge tone="green">خلاصهٔ مدیر برای مدیرعامل</Badge>
                {(summary.period_from || summary.period_to) && (
                  <span className="report-card__meta">
                    {summary.period_from ? formatDualShort(summary.period_from) : '—'} تا {summary.period_to ? formatDualShort(summary.period_to) : '—'}
                  </span>
                )}
              </span>
            </button>
          ))}
        </div>
      ) : (
        <div className="reports-list">
          {items.map((report) => {
            const mineRecipient = (report.recipients ?? []).find((recipient) => recipient.user_id === user?.id);
            const unread = tab === 'inbox' && mineRecipient && !mineRecipient.read_at;
            return (
              <button key={report.id} type="button" className={`report-card ${unread ? 'is-unread' : ''}`} onClick={() => setDetailId(report.id)}>
                <span className="report-card__head">
                  <span className={`report-card__icon report-card__icon--${report.route === 'ceo_only' ? 'gold' : report.route === 'manager_and_ceo' ? 'blue' : 'lapis'}`}>
                    <FileText size={18} />
                  </span>
                  <span className="report-card__title">
                    <strong>
                      {unread && <span className="unread-dot" aria-label="خوانده‌نشده" />}
                      {report.title}
                    </strong>
                    <small>
                      {tab === 'inbox' ? `از ${report.author?.name ?? '—'} · ${report.author?.department?.name ?? ''}` : formatMoment(report.created_at)}
                    </small>
                  </span>
                  <span className="report-card__date">{tab === 'mine' ? formatMoment(report.created_at) : ''}</span>
                </span>
                <span className="report-card__preview">{report.body}</span>
                <span className="report-card__foot">
                  <Badge tone={report.route === 'ceo_only' ? 'gold' : report.route === 'manager_and_ceo' ? 'blue' : 'gray'}>
                    {report.route_label}
                  </Badge>
                  {report.basis_label && <Badge tone="gold">{report.basis_label}</Badge>}
                  {report.task && (
                    <span className="report-card__meta">
                      <UserRound size={12} /> تسک: {report.task.title}
                    </span>
                  )}
                  {report.summary ? (
                    <Badge tone="green">در خلاصه</Badge>
                  ) : report.route === 'manager' ? (
                    <Badge tone="amber">در انتظار خلاصهٔ مدیر</Badge>
                  ) : null}
                </span>
              </button>
            );
          })}
        </div>
      )}

      <ReportFormModal open={formOpen} onClose={() => setFormOpen(false)} />
      <SummaryFormModal open={summaryFormOpen} onClose={() => setSummaryFormOpen(false)} />
      <ReportDetailDrawer
        reportId={detailId}
        open={Boolean(detailId)}
        onClose={() => setDetailId(null)}
        onOpenTask={(taskId) => setDetailTaskId(taskId)}
      />
      <SummaryDetailDrawer
        summaryId={summaryId}
        open={Boolean(summaryId)}
        onClose={() => setSummaryId(null)}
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
