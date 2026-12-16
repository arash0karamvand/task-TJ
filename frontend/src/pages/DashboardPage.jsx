import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, CalendarClock, Check, CheckCircle2, ClipboardList, Inbox, ListTodo, Loader2 } from 'lucide-react';

import { useAuth } from '@/features/auth/AuthContext';
import { usePermissions } from '@/features/auth/usePermissions';
import { useToast } from '@/shared/ui/Toast';
import { useDashboard } from '@/features/dashboard/queries';
import { useCompleteDailyOccurrence, useDailyTasks } from '@/features/dailyTasks/queries';
import StatCard from '@/features/dashboard/components/StatCard';
import TaskMiniRow from '@/features/dashboard/components/TaskMiniRow';
import { roleLabel } from '@/entities/user/model';
import { formatDualDate, todayISO } from '@/shared/lib/date';
import Badge from '@/shared/ui/Badge';
import EmptyState from '@/shared/ui/EmptyState';
import PageHeader from '@/shared/ui/PageHeader';
import Spinner from '@/shared/ui/Spinner';

function greeting() {
  const hour = Number(
    new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Tehran', hour: '2-digit', hour12: false }).format(new Date()),
  );
  if (hour < 12) return 'صبح بخیر';
  if (hour < 17) return 'بعدازظهر بخیر';
  return 'شب بخیر';
}

function Panel({ icon: Icon, title, subtitle, onMore, to, children }) {
  return (
    <section className="panel">
      <div className="panel__head">
        <div className="panel__title">
          <span className="panel__icon">
            <Icon size={17} />
          </span>
          <div>
            <h2>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
        </div>
        {to && (
          <Link to={to} className="panel__more">
            همه
            <ArrowLeft size={14} />
          </Link>
        )}
      </div>
      <div className="panel__body">{children}</div>
    </section>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();
  const { isManager, canSee } = usePermissions();
  const toast = useToast();
  const { data, isLoading, isError, error, refetch } = useDashboard();
  const today = todayISO();
  const { data: dailyResponse } = useDailyTasks(
    { date: today, scope: 'mine' },
    { enabled: canSee('daily_tasks') },
  );
  const completeDaily = useCompleteDailyOccurrence();
  const dailyOccurrences = dailyResponse?.data ?? [];

  const toggleDaily = async (occurrence) => {
    try {
      await completeDaily.mutateAsync({
        id: occurrence.id,
        payload: { status: occurrence.status === 'done' ? 'pending' : 'done' },
      });
    } catch (requestError) {
      toast.error(requestError.message || 'تغییر وضعیت کار روزانه انجام نشد.');
    }
  };

  const stats = data?.stats ?? {};
  const tomorrow = data?.tomorrow ?? [];
  const mine = data?.mine ?? [];

  return (
    <>
      <PageHeader
        eyebrow="نمای کلی"
        title={`${greeting()}، ${user?.name?.split(' ')[0] ?? ''}`}
        subtitle={`${roleLabel(user?.role)}${user?.department?.name ? ` · ${user.department.name}` : ''} · ${formatDualDate(todayISO())}`}
        actions={
          <div className="dashboard-chips">
            <Badge tone="gold">{roleLabel(user?.role)}</Badge>
            {data?.team && (
              <Badge tone="gray">
                {data.team.users_count} عضو تیم · {data.team.open_tasks} تسک باز
              </Badge>
            )}
          </div>
        }
      />

      {isError && (
        <div className="alert alert--error" role="alert">
          <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
          <span>{error?.message || 'دریافت اطلاعات داشبورد انجام نشد.'}</span>
          <button type="button" className="alert__action" onClick={() => refetch()}>
            تلاش دوباره
          </button>
        </div>
      )}

      {isLoading ? (
        <div className="dashboard-loading">
          <Spinner size="lg" />
          <span>در حال آماده‌سازی داشبورد…</span>
        </div>
      ) : (
        <>
          <div className="stats-grid">
            <StatCard
              icon={ListTodo}
              label="تسک‌های باز"
              value={stats.open ?? 0}
              hint={isManager ? 'در کل سازمان' : 'ارجاع‌شده به شما'}
              tone="lapis"
            />
            <StatCard
              icon={Loader2}
              label="در حال انجام"
              value={stats.in_progress ?? 0}
              hint="نیازمند پیگیری"
              tone="blue"
            />
            <StatCard
              icon={CalendarClock}
              label="کارهای فردا"
              value={stats.tomorrow ?? 0}
              hint="در تقویم فردا"
              tone="gold"
            />
            <StatCard
              icon={AlertTriangle}
              label="عقب‌افتاده"
              value={stats.overdue ?? 0}
              hint="گذشته از سررسید"
              tone={stats.overdue ? 'red' : 'green'}
            />
          </div>

          <div className="dashboard-grid">
            <Panel
              icon={CalendarClock}
              title="کارهای فردا"
              subtitle={data?.tomorrow_date ? formatDualDate(data.tomorrow_date) : 'تسک‌های سررسید فردا'}
              to="/calendar"
            >
              {tomorrow.length > 0 ? (
                <div className="task-mini-list">
                  {tomorrow.map((task) => (
                    <TaskMiniRow key={task.id} task={task} />
                  ))}
                </div>
              ) : (
                <EmptyState
                  icon={CalendarClock}
                  title="فردا کار برنامه‌ریزی‌شده‌ای ندارید"
                  text="تسک‌هایی که برای فردا سررسید دارند اینجا نمایش داده می‌شوند."
                />
              )}
            </Panel>

            <Panel
              icon={CheckCircle2}
              title="تسک‌های من"
              subtitle="آخرین کارهای ارجاع‌شده به شما"
              to="/tasks"
            >
              {mine.length > 0 ? (
                <div className="task-mini-list">
                  {mine.map((task) => (
                    <TaskMiniRow key={task.id} task={task} />
                  ))}
                </div>
              ) : (
                <EmptyState
                  icon={Inbox}
                  title="تسکی به شما ارجاع نشده است"
                  text="به‌زودی تسک‌های جدید در این بخش نمایش داده می‌شوند."
                />
              )}
            </Panel>
            {canSee('daily_tasks') && (
              <Panel
                icon={ClipboardList}
                title="کارهای روزانهٔ امروز"
                subtitle="وظایف روزانهٔ ثبت‌شده برای شما"
                to="/daily-tasks"
              >
                {dailyOccurrences.length > 0 ? (
                  <div className="daily-dashboard-list">
                    {dailyOccurrences.map((occurrence) => (
                      <div key={occurrence.id} className={`daily-occurrence ${occurrence.status === 'done' ? 'is-done' : ''}`}>
                        <button
                          type="button"
                          className="daily-check"
                          onClick={() => toggleDaily(occurrence)}
                          disabled={completeDaily.isPending}
                          title={occurrence.status === 'done' ? 'بازگردانی به در انتظار' : 'انجام شد'}
                        >
                          {occurrence.status === 'done' ? <Check size={13} /> : null}
                        </button>
                        <span className="daily-occurrence__name">{occurrence.template?.title ?? 'کار روزانه'}</span>
                        {occurrence.template?.department?.name && (
                          <small className="u-dim">{occurrence.template.department.name}</small>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <EmptyState
                    icon={ClipboardList}
                    title="کار روزانه‌ای برای امروز ندارید"
                    text="کارهای تکرارشوندهٔ تعریف‌شده در صفحهٔ «کارهای روزانه» اینجا نمایش داده می‌شوند."
                  />
                )}
              </Panel>
            )}
          </div>
        </>
      )}
    </>
  );
}
