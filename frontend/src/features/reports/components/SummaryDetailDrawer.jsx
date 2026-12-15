import { AlertTriangle, FileCheck2, FileText, Link2, UserRound } from 'lucide-react';

import { formatDualDate, formatMoment } from '@/shared/lib/date';
import Badge from '@/shared/ui/Badge';
import Drawer from '@/shared/ui/Drawer';
import Spinner from '@/shared/ui/Spinner';
import { useReportSummary } from '../queries';

export default function SummaryDetailDrawer({ summaryId, open, onClose, onOpenTask }) {
  const { data: summary, isLoading, isError, error } = useReportSummary(open ? summaryId : null);

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={summary?.title || 'خلاصهٔ گزارش‌ها'}
      subtitle={summary ? `ارسال‌شده توسط ${summary.manager?.name ?? '—'} · ${formatMoment(summary.created_at)}` : 'در حال دریافت خلاصه…'}
    >
      {isLoading && (
        <div className="drawer-loading">
          <Spinner size="lg" />
          <span>در حال دریافت خلاصه…</span>
        </div>
      )}

      {isError && (
        <div className="alert alert--error" role="alert">
          <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
          <span>{error?.message || 'دریافت خلاصه انجام نشد.'}</span>
        </div>
      )}

      {summary && (
        <div className="task-detail">
          <div className="task-detail__badges">
            <Badge tone="green">
              <FileCheck2 size={12} /> خلاصهٔ مدیر
            </Badge>
            <Badge tone="gray">{summary.reports?.length ?? 0} گزارش پیوست</Badge>
            {(summary.period_from || summary.period_to) && (
              <Badge tone="gray">
                بازه: {summary.period_from ? formatDualDate(summary.period_from) : '—'} تا {summary.period_to ? formatDualDate(summary.period_to) : '—'}
              </Badge>
            )}
          </div>

          <section className="task-section">
            <div className="task-section__head">
              <h3>متن خلاصه</h3>
            </div>
            <p className="task-description report-body">{summary.body}</p>
          </section>

          <section className="task-section">
            <div className="task-section__head">
              <h3>
                <FileText size={16} /> گزارش‌های پیوست‌شده (متن خام)
                <span className="count-pill">{summary.reports?.length ?? 0}</span>
              </h3>
            </div>

            <div className="summary-reports">
              {(summary.reports ?? []).map((report) => (
                <article key={report.id} className="summary-report">
                  <header>
                    <strong>{report.title}</strong>
                    <div className="summary-report__meta">
                      <span>
                        <UserRound size={12} /> {report.author?.name ?? '—'}
                      </span>
                      <span>{report.department?.name}</span>
                      <span>{report.created_at ? formatDualDate(report.created_at.slice(0, 10)) : ''}</span>
                    </div>
                    <div className="summary-report__badges">
                      <Badge tone="gray">مسیر: {report.route_label}</Badge>
                      {report.basis_label && <Badge tone="gold">{report.basis_label}</Badge>}
                    </div>
                    {report.task && !report.task.trashed && onOpenTask && (
                      <button
                        type="button"
                        className="summary-report__task"
                        onClick={() => onOpenTask(report.task.id)}
                      >
                        <Link2 size={13} /> تسک مرتبط: {report.task.title}
                        <span>بازکردن</span>
                      </button>
                    )}
                  </header>
                  <p>{report.body}</p>
                </article>
              ))}
            </div>
          </section>
        </div>
      )}
    </Drawer>
  );
}
