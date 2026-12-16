import { useMemo, useState } from 'react';
import { AlertTriangle, CalendarDays, Check, ChevronLeft, ChevronRight, ClipboardList, Pencil, Plus, RefreshCw } from 'lucide-react';

import { useAuth } from '@/features/auth/AuthContext';
import { usePermissions } from '@/features/auth/usePermissions';
import DailyTemplateFormModal from '@/features/dailyTasks/components/DailyTemplateFormModal';
import { useCompleteDailyOccurrence, useDailyTaskTemplates, useDailyTasks } from '@/features/dailyTasks/queries';
import {
  addDaysISO,
  faDigits,
  formatDualDate,
  formatDualShort,
  todayISO,
  weekdayIndex,
  weekdayName,
} from '@/shared/lib/date';
import { useToast } from '@/shared/ui/Toast';
import Badge from '@/shared/ui/Badge';
import Button from '@/shared/ui/Button';
import EmptyState from '@/shared/ui/EmptyState';
import PageHeader from '@/shared/ui/PageHeader';
import Spinner from '@/shared/ui/Spinner';

function weekStartOf(iso) {
  return addDaysISO(iso, -weekdayIndex(iso));
}

export default function DailyTasksPage() {
  const { user } = useAuth();
  const { isManager } = usePermissions();
  const toast = useToast();
  const today = todayISO();
  const [weekStart, setWeekStart] = useState(() => weekStartOf(today));
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState(null);

  const days = useMemo(() => Array.from({ length: 7 }, (_, index) => addDaysISO(weekStart, index)), [weekStart]);
  const from = days[0];
  const to = days[6];

  const { data: listResponse, isLoading, isFetching, isError, error, refetch } = useDailyTasks({ from, to });
  const { data: templatesResponse } = useDailyTaskTemplates();
  const completeOccurrence = useCompleteDailyOccurrence();

  const occurrences = listResponse?.data ?? [];
  const templates = templatesResponse?.data ?? [];
  const canManage = Boolean(listResponse?.meta?.can_manage ?? templatesResponse?.meta?.can_manage ?? isManager);

  const occurrencesByCell = useMemo(() => {
    const map = new Map();
    occurrences.forEach((occurrence) => {
      const key = `${occurrence.template_id}|${occurrence.due_date}`;
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(occurrence);
    });
    return map;
  }, [occurrences]);

  const rows = useMemo(() => {
    const usedTemplateIds = new Set(occurrences.map((item) => item.template_id));
    return templates.filter((template) => template.is_active || usedTemplateIds.has(template.id));
  }, [templates, occurrences]);

  const toggleOccurrence = async (occurrence) => {
    const nextStatus = occurrence.status === 'done' ? 'pending' : 'done';
    try {
      await completeOccurrence.mutateAsync({ id: occurrence.id, payload: { status: nextStatus } });
    } catch (requestError) {
      toast.error(requestError.message || 'تغییر وضعیت کار روزانه انجام نشد.');
    }
  };

  const openNewTemplate = () => {
    setEditingTemplate(null);
    setTemplateModalOpen(true);
  };

  const openEditTemplate = (template) => {
    setEditingTemplate(template);
    setTemplateModalOpen(true);
  };

  const canComplete = (occurrence) => isManager || Number(occurrence.user_id) === Number(user?.id);

  return (
    <>
      <PageHeader
        eyebrow="کارهای تکرارشونده"
        title="جدول کارهای روزانه"
        subtitle="برنامهٔ کارهای روزمره مثل نظافت و پذیرایی برای هر فرد؛ جدا از تسک‌های عادی"
        actions={
          <>
            <Button variant="secondary" size="sm" icon={RefreshCw} onClick={() => refetch()} loading={isFetching}>
              به‌روزرسانی
            </Button>
            {canManage && (
              <Button icon={Plus} onClick={openNewTemplate}>
                قالب جدید
              </Button>
            )}
          </>
        }
      />

      <div className="panel daily-toolbar">
        <div className="daily-toolbar__nav">
          <Button variant="secondary" size="sm" icon={ChevronRight} onClick={() => setWeekStart(addDaysISO(weekStart, -7))}>
            هفته قبل
          </Button>
          <Button variant="secondary" size="sm" onClick={() => setWeekStart(weekStartOf(today))}>
            این هفته
          </Button>
          <Button variant="secondary" size="sm" icon={ChevronLeft} onClick={() => setWeekStart(addDaysISO(weekStart, 7))}>
            هفته بعد
          </Button>
        </div>
        <div className="daily-toolbar__range">
          <CalendarDays size={15} />
          <span>
            {formatDualDate(from)} تا {formatDualDate(to)}
          </span>
          <Badge tone="gray">{faDigits(occurrences.length)} کار در این هفته</Badge>
        </div>
        {isFetching && !isLoading && <Spinner />}
      </div>

      {isError && (
        <div className="alert alert--error" role="alert" style={{ marginTop: 12 }}>
          <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
          <span>{error?.message || 'دریافت جدول کارهای روزانه انجام نشد.'}</span>
          <button type="button" className="alert__action" onClick={() => refetch()}>تلاش دوباره</button>
        </div>
      )}

      {isLoading ? (
        <div className="task-skeleton-list">
          {Array.from({ length: 4 }).map((_, index) => (
            <span key={index} className="skeleton report-skeleton" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <div className="panel">
          <EmptyState
            icon={ClipboardList}
            title="هنوز قالب کار روزانه‌ای تعریف نشده است"
            text={canManage
              ? 'با دکمهٔ «قالب جدید» کارهای تکرارشونده مثل نظافت روزانه را برای افراد یا به‌صورت چرخشی تعریف کنید.'
              : 'مدیر یا مدیرعامل هنوز جدول کارهای روزانه‌ای تعریف نکرده است.'}
            action={canManage ? <Button size="sm" icon={Plus} onClick={openNewTemplate}>قالب جدید</Button> : null}
          />
        </div>
      ) : (
        <div className="panel daily-grid-wrap">
          <div className="daily-grid-scroll">
            <table className="daily-grid">
              <thead>
                <tr>
                  <th className="daily-grid__duty">کار روزانه</th>
                  {days.map((day) => (
                    <th key={day} className={day === today ? 'is-today' : ''}>
                      <span>{weekdayName(day)}</span>
                      <small>{formatDualShort(day)}</small>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((template) => (
                  <tr key={template.id}>
                    <th className="daily-grid__duty">
                      <div className="daily-duty-title">
                        <strong>{template.title}</strong>
                        {canManage && (
                          <button type="button" className="icon-btn" onClick={() => openEditTemplate(template)} title="ویرایش قالب">
                            <Pencil size={14} />
                          </button>
                        )}
                      </div>
                      <small className="daily-duty-meta">
                        <Badge tone={template.recurrence === 'daily' ? 'blue' : template.recurrence === 'weekly' ? 'amber' : 'green'}>
                          {template.recurrence_label}
                        </Badge>{' '}
                        {template.assignee_mode === 'rotation' ? 'چرخشی' : 'ثابت'}
                        {template.users?.length ? ` · ${template.users.map((item) => item.name).join('، ')}` : ''}
                      </small>
                    </th>
                    {days.map((day) => {
                      const cellOccurrences = occurrencesByCell.get(`${template.id}|${day}`) ?? [];
                      return (
                        <td key={day} className={day === today ? 'is-today' : ''}>
                          {cellOccurrences.length === 0 ? (
                            <span className="daily-cell-empty">—</span>
                          ) : (
                            cellOccurrences.map((occurrence) => (
                              <div
                                key={occurrence.id}
                                className={`daily-occurrence ${occurrence.status === 'done' ? 'is-done' : ''}`}
                                title={occurrence.note || ''}
                              >
                                <button
                                  type="button"
                                  className="daily-check"
                                  onClick={() => toggleOccurrence(occurrence)}
                                  disabled={!canComplete(occurrence) || completeOccurrence.isPending}
                                  title={occurrence.status === 'done' ? 'بازگردانی به در انتظار' : 'علامت‌زدن به‌عنوان انجام‌شده'}
                                >
                                  {occurrence.status === 'done' ? <Check size={13} /> : null}
                                </button>
                                <span className="daily-occurrence__name">{occurrence.user?.name ?? '—'}</span>
                              </div>
                            ))
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="u-dim u-small daily-grid__hint">
            هر کاربر فقط کارهای خودش را می‌تواند انجام‌شده علامت بزند؛ مدیران و مدیرعامل می‌توانند وضعیت همه را تغییر دهند.
          </p>
        </div>
      )}

      <DailyTemplateFormModal
        open={templateModalOpen}
        template={editingTemplate}
        onClose={() => {
          setTemplateModalOpen(false);
          setEditingTemplate(null);
        }}
      />
    </>
  );
}
