import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  Building2,
  CheckCircle2,
  FileText,
  Forward,
  Inbox,
  Link2,
  LogOut,
  Mail,
  Phone,
  ShieldCheck,
  Ticket,
  UserRound,
} from 'lucide-react';

import { roleLabel } from '@/entities/user/model';
import { useToggleDirectReport, useUserArchive, useUserDetail } from '@/features/users/queries';
import TaskRow from '@/features/tasks/components/TaskRow';
import { formatDualDate, formatMoment } from '@/shared/lib/date';
import Avatar from '@/shared/ui/Avatar';
import Badge from '@/shared/ui/Badge';
import Drawer from '@/shared/ui/Drawer';
import EmptyState from '@/shared/ui/EmptyState';
import Spinner from '@/shared/ui/Spinner';
import { useToast } from '@/shared/ui/Toast';

export default function PersonDrawer({ userId, open, onClose, onOpenTask, initialTab = 'open' }) {
  const toast = useToast();
  const [tab, setTab] = useState(initialTab);
  const { data, isLoading, isError, error } = useUserDetail(open ? userId : null);
  const archiveQuery = useUserArchive(open && tab === 'archive' ? userId : null);
  const toggleDirectReport = useToggleDirectReport();

  useEffect(() => {
    if (!open) return;
    setTab(initialTab);
  }, [open, userId, initialTab]);

  const user = data?.user;
  const tasks = data?.tasks ?? [];
  const counts = user?.counts ?? {};
  const logs = data?.direct_permission_logs ?? [];
  const archive = archiveQuery.data;
  const archiveCounts = archive?.counts ?? {};

  const changeDirectReport = async (event) => {
    const enabled = event.target.checked;

    try {
      await toggleDirectReport.mutateAsync({ id: userId, payload: { enabled } });
      toast.success(
        enabled
          ? 'مجوز ارسال مستقیم به مدیرعامل فعال شد و در لاگ ثبت گردید.'
          : 'مجوز ارسال مستقیم به مدیرعامل لغو شد و در لاگ ثبت گردید.',
      );
    } catch (requestError) {
      toast.error(requestError.message || 'تغییر مجوز انجام نشد.');
    }
  };

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={user ? user.name : 'پروندهٔ عضو تیم'}
      subtitle={
        user
          ? `${roleLabel(user.role)} · ${user.department?.name ?? 'بدون دپارتمان'}${user.is_offboarded ? ' · خارج‌شده' : ''}`
          : 'در حال دریافت اطلاعات…'
      }
    >
      {isLoading && (
        <div className="drawer-loading">
          <Spinner size="lg" />
          <span>در حال دریافت پروندهٔ عضو…</span>
        </div>
      )}

      {isError && (
        <div className="alert alert--error" role="alert">
          <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
          <span>{error?.message || 'دریافت اطلاعات عضو انجام نشد.'}</span>
        </div>
      )}

      {user && (
        <div className="person-detail">
          {user.is_offboarded && (
            <div className="offboarded-banner">
              <LogOut size={15} />
              <span>
                این کاربر از سازمان خارج شده است
                {user.left_at ? ` (${formatMoment(user.left_at)})` : ''}. آرشیو کارهای او همچنان در دسترس مدیر و مدیرعامل است.
              </span>
            </div>
          )}

          <div className="person-detail__identity">
            <Avatar name={user.name} size="xl" />
            <div>
              <strong>{user.name}</strong>
              <p>{user.job_title || roleLabel(user.role)}</p>
              <div className="person-detail__badges">
                <Badge tone={user.role === 'owner' ? 'gold' : user.role === 'supervisor' ? 'blue' : 'gray'}>
                  {roleLabel(user.role)}
                </Badge>
                <Badge tone="gray">{user.department?.name ?? 'بدون دپارتمان'}</Badge>
                {(user.roles ?? []).map((role) => (
                  <Badge key={role.id} tone="gray">
                    {role.name}
                  </Badge>
                ))}
                {user.is_offboarded ? <Badge tone="danger">خارج‌شده</Badge> : !user.is_active && <Badge tone="danger">غیرفعال</Badge>}
              </div>
            </div>
          </div>

          <div className="person-detail__facts">
            <span>
              <Mail size={14} />
              <span dir="ltr">{user.email}</span>
            </span>
            <span>
              <Phone size={14} />
              <span dir="ltr">{user.phone || 'ثبت نشده'}</span>
            </span>
            <span>
              <Building2 size={14} />
              {user.department?.name ?? 'بدون دپارتمان'}
            </span>
            <span>
              <UserRound size={14} />
              مدیر مستقیم: {user.manager?.name ?? (user.role === 'owner' ? '—' : 'مدیرعامل (یک درجه بالاتر)')}
            </span>
            <span>
              <UserRound size={14} />
              عضو از {user.created_at ? formatDualDate(user.created_at.slice(0, 10)) : '—'}
            </span>
          </div>

          <div className="person-detail__counts">
            <div>
              <small>تسک‌های باز</small>
              <strong className="u-num">{counts.open ?? 0}</strong>
            </div>
            <div>
              <small>عقب‌افتاده</small>
              <strong className="u-num">{counts.overdue ?? 0}</strong>
            </div>
            <div>
              <small>انجام‌شده</small>
              <strong className="u-num">{counts.done ?? 0}</strong>
            </div>
          </div>

          {data?.can_grant_direct_report && !user.is_offboarded && (
            <section className="task-section permission-section">
              <div className="task-section__head">
                <h3>
                  <ShieldCheck size={16} /> مجوز ارسال مستقیم گزارش به مدیرعامل
                </h3>
              </div>

              <label className="switch-row" htmlFor="direct-report-toggle">
                <span>
                  <strong>مجاز به ارسال مستقیم به مدیرعامل</strong>
                  <small>
                    گزارش‌های مسیر «فقط مدیرعامل» از مدیر مستقیم مخفی می‌مانند؛ فعال/لغو شدن مجوز همراه با نام شما و زمان در لاگ ثبت می‌شود.
                  </small>
                </span>
                <input
                  id="direct-report-toggle"
                  type="checkbox"
                  checked={Boolean(user.can_report_direct)}
                  disabled={toggleDirectReport.isPending}
                  onChange={changeDirectReport}
                />
                <span className="switch" aria-hidden="true" />
              </label>

              {logs.length > 0 && (
                <ul className="permission-log">
                  {logs.map((log) => (
                    <li key={log.id}>
                      <Badge tone={log.action === 'granted' ? 'green' : 'gray'}>
                        {log.action === 'granted' ? 'فعال‌سازی' : 'لغو'}
                      </Badge>
                      <span>
                        توسط {log.granted_by?.name ?? 'سیستم'}
                        {log.created_at ? ` · ${formatMoment(log.created_at)}` : ''}
                      </span>
                      {log.note && <small>{log.note}</small>}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          <div className="segmented person-tabs" role="group" aria-label="بخش‌های پرونده">
            <button
              type="button"
              className={`segmented__btn ${tab === 'open' ? 'is-active' : ''}`}
              onClick={() => setTab('open')}
            >
              <Inbox size={15} /> تسک‌های باز ({tasks.length})
            </button>
            <button
              type="button"
              className={`segmented__btn ${tab === 'archive' ? 'is-active' : ''}`}
              onClick={() => setTab('archive')}
            >
              <Archive size={15} /> آرشیو کارها
            </button>
          </div>

          {tab === 'open' && (
            <section className="task-section">
              <div className="task-section__head">
                <h3>
                  <Inbox size={16} />
                  تسک‌های باز
                  <span className="count-pill">{tasks.length}</span>
                </h3>
              </div>

              {tasks.length > 0 ? (
                <div className="task-list">
                  {tasks.map((task) => (
                    <TaskRow key={task.id} task={task} onOpen={onOpenTask} compact />
                  ))}
                </div>
              ) : (
                <EmptyState
                  icon={Inbox}
                  title={user.is_offboarded ? 'تسک بازی ندارد' : 'تسک بازی ندارد'}
                  text={
                    user.is_offboarded
                      ? 'تسک‌های باز این کاربر هنگام خروج به جانشین منتقل شده‌اند؛ سابقهٔ انتقال در آرشیو کارها ثبت است.'
                      : 'همهٔ کارهای این عضو بسته شده یا هنوز تسکی به او ارجاع نشده است.'
                  }
                />
              )}
            </section>
          )}

          {tab === 'archive' && (
            <section className="task-section archive-section">
              <div className="task-section__head">
                <h3>
                  <Archive size={16} /> آرشیو کارهای {user.name}
                </h3>
              </div>

              {archiveQuery.isLoading ? (
                <div className="drawer-loading">
                  <Spinner size="lg" />
                  <span>در حال دریافت آرشیو…</span>
                </div>
              ) : archiveQuery.isError ? (
                <div className="alert alert--error" role="alert">
                  {archiveQuery.error?.message || 'دریافت آرشیو انجام نشد.'}
                </div>
              ) : archive ? (
                <>
                  <div className="archive-counts">
                    <span>
                      <strong className="u-num">{archiveCounts.completed_tasks ?? 0}</strong>
                      تسک تمام‌شده
                    </span>
                    <span>
                      <strong className="u-num">{archiveCounts.reports ?? 0}</strong>
                      گزارش
                    </span>
                    <span>
                      <strong className="u-num">{archiveCounts.summaries ?? 0}</strong>
                      خلاصهٔ مدیر
                    </span>
                    <span>
                      <strong className="u-num">{archiveCounts.handovers ?? 0}</strong>
                      انتقال / واگذاری
                    </span>
                    <span>
                      <strong className="u-num">{archiveCounts.tickets ?? 0}</strong>
                      تیکت
                    </span>
                  </div>

                  {(archive.handovers ?? []).length > 0 && (
                    <div className="archive-block">
                      <h4>
                        <Forward size={15} /> سابقهٔ انتقال و واگذاری تسک‌ها
                      </h4>
                      <ul className="handover-list">
                        {archive.handovers.map((item) => (
                          <li key={item.id}>
                            <div className="handover-list__head">
                              <strong>{item.task?.title ?? 'تسک حذف‌شده'}</strong>
                              <Badge tone={item.action === 'reassigned_on_offboard' ? 'gold' : 'gray'}>
                                {item.action_label}
                              </Badge>
                              {item.task?.trashed && <Badge tone="danger">حذف‌شده</Badge>}
                            </div>
                            <p>
                              منتقل‌شده به: <strong>{item.to_user?.name ?? '—'}</strong>
                              {item.performed_by ? ` · ثبت توسط: ${item.performed_by.name}` : ''}
                              {item.created_at ? ` · ${formatMoment(item.created_at)}` : ''}
                            </p>
                            {item.note && <small>یادداشت: {item.note}</small>}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {(archive.reports ?? []).length > 0 && (
                    <div className="archive-block">
                      <h4>
                        <FileText size={15} /> گزارش‌های ثبت‌شدهٔ کاربر
                      </h4>
                      <div className="archive-report-list">
                        {archive.reports.map((report) => (
                          <article key={report.id} className="archive-report">
                            <header>
                              <strong>{report.title}</strong>
                              <span>{report.created_at ? formatDualDate(report.created_at.slice(0, 10)) : ''}</span>
                            </header>
                            <div className="archive-report__badges">
                              <Badge tone={report.route === 'ceo_only' ? 'gold' : report.route === 'manager_and_ceo' ? 'blue' : 'gray'}>
                                {report.route_label}
                              </Badge>
                              {report.basis_label && <Badge tone="gold">{report.basis_label}</Badge>}
                              {report.summary && <Badge tone="green">در خلاصه: {report.summary.title}</Badge>}
                            </div>
                            {report.task && !report.task.trashed && onOpenTask && (
                              <button
                                type="button"
                                className="summary-report__task"
                                onClick={() => onOpenTask({ id: report.task.id })}
                              >
                                <Link2 size={13} /> تسک مرتبط: {report.task.title}
                                <span>بازکردن</span>
                              </button>
                            )}
                            <p>{report.body}</p>
                          </article>
                        ))}
                      </div>
                    </div>
                  )}

                  {(archive.summaries ?? []).length > 0 && (
                    <div className="archive-block">
                      <h4>
                        <CheckCircle2 size={15} /> خلاصه‌های ارسالی مدیر
                      </h4>
                      <div className="archive-report-list">
                        {archive.summaries.map((summary) => (
                          <article key={summary.id} className="archive-report">
                            <header>
                              <strong>{summary.title}</strong>
                              <span>{summary.created_at ? formatDualDate(summary.created_at.slice(0, 10)) : ''}</span>
                            </header>
                            <div className="archive-report__badges">
                              <Badge tone="green">{summary.reports_count ?? summary.reports?.length ?? 0} گزارش پیوست</Badge>
                            </div>
                            <p>{summary.body}</p>
                          </article>
                        ))}
                      </div>
                    </div>
                  )}

                  {(archive.completed_tasks ?? []).length > 0 && (
                    <div className="archive-block">
                      <h4>
                        <CheckCircle2 size={15} /> تسک‌های تمام‌شده / لغوشده
                      </h4>
                      <div className="task-list">
                        {archive.completed_tasks.map((task) => (
                          <TaskRow key={task.id} task={task} onOpen={onOpenTask} compact />
                        ))}
                      </div>
                    </div>
                  )}

                  {(archive.tickets ?? []).length > 0 && (
                    <div className="archive-block">
                      <h4>
                        <Ticket size={15} /> تیکت‌های ثبت‌شده
                      </h4>
                      <ul className="archive-ticket-list">
                        {archive.tickets.map((ticket) => (
                          <li key={ticket.id}>
                            <strong>{ticket.subject}</strong>
                            <Badge tone={ticket.status === 'closed' ? 'gray' : ticket.status === 'answered' ? 'green' : 'blue'}>
                              {ticket.status_label}
                            </Badge>
                            <small>{ticket.created_at ? formatMoment(ticket.created_at) : ''}</small>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {[archiveCounts.completed_tasks, archiveCounts.reports, archiveCounts.summaries, archiveCounts.handovers, archiveCounts.tickets].every((value) => !value) && (
                    <EmptyState
                      icon={Archive}
                      title="آرشیو خالی است"
                      text="هنوز کار تمام‌شده، گزارش، خلاصه یا انتقالی برای این کاربر ثبت نشده است."
                    />
                  )}
                </>
              ) : null}
            </section>
          )}
        </div>
      )}
    </Drawer>
  );
}
