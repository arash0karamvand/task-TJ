import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CalendarDays, FileText, Link2, Lock, UserRound } from 'lucide-react';

import { queryKeys } from '@/shared/api/queryKeys';
import { formatDualDate, formatMoment } from '@/shared/lib/date';
import Avatar from '@/shared/ui/Avatar';
import Badge from '@/shared/ui/Badge';
import Drawer from '@/shared/ui/Drawer';
import Spinner from '@/shared/ui/Spinner';
import { useReport } from '../queries';

export default function ReportDetailDrawer({ reportId, open, onClose, onOpenTask }) {
  const queryClient = useQueryClient();
  const { data: report, isLoading, isError, error } = useReport(open ? reportId : null);

  useEffect(() => {
    if (report?.id) {
      queryClient.invalidateQueries({ queryKey: queryKeys.notifications });
    }
  }, [report?.id, queryClient]);

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={report?.title || 'جزئیات گزارش'}
      subtitle={report ? `ارسال‌شده توسط ${report.author?.name ?? '—'} · ${formatMoment(report.created_at)}` : 'در حال دریافت گزارش…'}
    >
      {isLoading && (
        <div className="drawer-loading">
          <Spinner size="lg" />
          <span>در حال دریافت گزارش…</span>
        </div>
      )}

      {isError && (
        <div className="alert alert--error" role="alert">
          <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
          <span>{error?.message || 'دریافت گزارش انجام نشد.'}</span>
        </div>
      )}

      {report && (
        <div className="task-detail">
          <div className="task-detail__badges">
            <Badge tone={report.route === 'ceo_only' ? 'gold' : report.route === 'manager_and_ceo' ? 'blue' : 'gray'}>
              مسیر: {report.route_label}
            </Badge>
            {report.basis_label && <Badge tone="gold">{report.basis_label}</Badge>}
            {report.summary ? (
              <Badge tone="green">در خلاصه: {report.summary.title}</Badge>
            ) : (
              report.route === 'manager' && <Badge tone="amber">هنوز خلاصه نشده</Badge>
            )}
          </div>

          <div className="task-meta-grid">
            <div className="task-meta-item">
              <span className="task-meta-item__icon">
                <UserRound size={15} />
              </span>
              <span>
                <small>فرستنده</small>
                <strong>{report.author?.name ?? '—'}</strong>
              </span>
            </div>
            <div className="task-meta-item">
              <span className="task-meta-item__icon">
                <CalendarDays size={15} />
              </span>
              <span>
                <small>تاریخ ارسال</small>
                <strong>{report.created_at ? formatDualDate(report.created_at.slice(0, 10)) : '—'}</strong>
              </span>
            </div>
            {report.task && (
              report.task.trashed || !onOpenTask ? (
                <div className="task-meta-item">
                  <span className="task-meta-item__icon">
                    <Link2 size={15} />
                  </span>
                  <span>
                    <small>تسک مرتبط</small>
                    <strong>{report.task.title}</strong>
                  </span>
                </div>
              ) : (
                <button
                  type="button"
                  className="task-meta-item task-meta-item--clickable"
                  onClick={() => onOpenTask(report.task.id)}
                  title="بازکردن پنجرهٔ جزئیات تسک"
                >
                  <span className="task-meta-item__icon">
                    <Link2 size={15} />
                  </span>
                  <span>
                    <small>تسک مرتبط — برای بازکردن کلیک کنید</small>
                    <strong>{report.task.title}</strong>
                  </span>
                </button>
              )
            )}
            {report.department && (
              <div className="task-meta-item">
                <span className="task-meta-item__icon">
                  <FileText size={15} />
                </span>
                <span>
                  <small>دپارتمان</small>
                  <strong>{report.department.name}</strong>
                </span>
              </div>
            )}
          </div>

          <section className="task-section">
            <div className="task-section__head">
              <h3>متن گزارش</h3>
            </div>
            <p className="task-description report-body">{report.body}</p>
          </section>

          {report.recipients?.length > 0 && (
            <section className="task-section">
              <div className="task-section__head">
                <h3>
                  <Lock size={15} /> گیرندگان
                </h3>
              </div>
              <ul className="report-recipients">
                {report.recipients.map((recipient) => (
                  <li key={recipient.user_id}>
                    <Avatar name={recipient.user?.name} size="sm" />
                    <span>{recipient.user?.name}</span>
                    <Badge tone={recipient.role === 'cc' ? 'gray' : 'blue'}>
                      {recipient.role === 'cc' ? 'رونوشت' : 'گیرنده'}
                    </Badge>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </Drawer>
  );
}
