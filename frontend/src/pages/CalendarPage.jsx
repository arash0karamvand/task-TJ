import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Flag,
  Plus,
  RefreshCw,
} from 'lucide-react';

import { PRIORITY_LIST } from '@/entities/task/model';
import TaskDetailDrawer from '@/features/tasks/components/TaskDetailDrawer';
import TaskFormModal from '@/features/tasks/components/TaskFormModal';
import TaskRow from '@/features/tasks/components/TaskRow';
import { useCalendarTasks } from '@/features/tasks/queries';
import { buildMonthGrid, monthRange, shiftMonth } from '@/shared/lib/calendar';
import {
  WEEKDAYS_SHORT,
  addDaysISO,
  currentGregorian,
  currentJalali,
  faDigits,
  formatDualDate,
  gregorianOf,
  jalaliOf,
  todayISO,
  weekdayName,
} from '@/shared/lib/date';
import Badge from '@/shared/ui/Badge';
import Button from '@/shared/ui/Button';
import EmptyState from '@/shared/ui/EmptyState';
import PageHeader from '@/shared/ui/PageHeader';
import Spinner from '@/shared/ui/Spinner';

const CALENDAR_VIEWS = [
  { value: 'jalali', label: 'شمسی' },
  { value: 'gregorian', label: 'میلادی' },
];

export default function CalendarPage() {
  const today = todayISO();
  const tomorrow = addDaysISO(today, 1);
  const initialJalali = currentJalali();

  const [calendar, setCalendar] = useState('jalali');
  const [cursor, setCursor] = useState({ year: initialJalali.jy, month: initialJalali.jm });
  const [selectedDate, setSelectedDate] = useState(today);

  const [formOpen, setFormOpen] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [detailTaskId, setDetailTaskId] = useState(null);

  const grid = useMemo(() => buildMonthGrid(calendar, cursor.year, cursor.month), [calendar, cursor]);

  const { data, isLoading, isFetching, isError, error, refetch } = useCalendarTasks({
    from: grid.start,
    to: grid.end,
  });

  const daysMap = useMemo(
    () => Object.fromEntries((data?.days ?? []).map((day) => [day.date, day])),
    [data],
  );

  const selectedDay = daysMap[selectedDate];
  const selectedTasks = selectedDay?.tasks ?? [];

  const monthTotals = useMemo(() => {
    const days = data?.days ?? [];
    return {
      tasks: days.reduce((sum, day) => sum + day.total, 0),
      overdue: days.reduce((sum, day) => sum + day.overdue, 0),
      done: days.reduce((sum, day) => sum + day.done, 0),
    };
  }, [data]);

  const switchCalendar = (next) => {
    if (next === calendar) return;
    const base = next === 'jalali' ? jalaliOf(selectedDate) : gregorianOf(selectedDate);
    setCalendar(next);
    setCursor({ year: next === 'jalali' ? base.jy : base.gy, month: next === 'jalali' ? base.jm : base.gm });
  };

  const shift = (delta) => {
    const next = shiftMonth(calendar, cursor.year, cursor.month, delta);
    setCursor(next);
    setSelectedDate(monthRange(calendar, next.year, next.month).from);
  };

  const goToday = () => {
    const j = currentJalali();
    const g = currentGregorian();
    setCursor(calendar === 'jalali' ? { year: j.jy, month: j.jm } : { year: g.gy, month: g.gm });
    setSelectedDate(today);
  };

  const goTomorrow = () => {
    const base = calendar === 'jalali' ? jalaliOf(tomorrow) : gregorianOf(tomorrow);
    setCursor({ year: calendar === 'jalali' ? base.jy : base.gy, month: calendar === 'jalali' ? base.jm : base.gm });
    setSelectedDate(tomorrow);
  };

  // On phones the agenda panel sits below the month grid; bring it into view after picking a day.
  const selectDate = (iso) => {
    setSelectedDate(iso);
    if (typeof window !== 'undefined' && window.matchMedia('(max-width: 760px)').matches) {
      window.requestAnimationFrame(() => {
        document.getElementById('calendar-agenda')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
  };

  const openCreate = (date = selectedDate) => {
    setEditingTask(null);
    setFormOpen(true);
    setSelectedDate(date);
  };

  const openEdit = (task) => {
    setDetailTaskId(null);
    setEditingTask(task);
    setFormOpen(true);
  };

  return (
    <>
      <PageHeader
        eyebrow="تقویم دوگانه"
        title="تقویم کارهای سازمان"
        subtitle={`${formatDualDate(today)} · نمای ${calendar === 'jalali' ? 'شمسی' : 'میلادی'} با تاریخ مقابل`}
        actions={
          <>
            <div className="segmented" role="group" aria-label="نوع تقویم">
              {CALENDAR_VIEWS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  className={`segmented__btn ${calendar === option.value ? 'is-active' : ''}`}
                  onClick={() => switchCalendar(option.value)}
                >
                  {option.label}
                </button>
              ))}
            </div>
            <Button variant="secondary" size="sm" icon={RefreshCw} onClick={() => refetch()} loading={isFetching}>
              به‌روزرسانی
            </Button>
            <Button icon={Plus} onClick={() => openCreate(selectedDate)}>
              تسک این روز
            </Button>
          </>
        }
      />

      <div className="calendar-summary">
        <span className="summary-chip">
          <CalendarDays size={14} />
          {faDigits(monthTotals.tasks)} تسک در این ماه
        </span>
        <span className={`summary-chip ${monthTotals.overdue ? 'summary-chip--red' : ''}`}>
          <AlertTriangle size={14} />
          {faDigits(monthTotals.overdue)} عقب‌افتاده
        </span>
        <span className="summary-chip summary-chip--green">
          <CheckCircle2 size={14} />
          {faDigits(monthTotals.done)} انجام‌شده
        </span>
        <span className="summary-chip summary-chip--gold">
          <Clock3 size={14} />
          فردا: {faDigits(daysMap[tomorrow]?.total ?? 0)} تسک
        </span>
        {isFetching && !isLoading && <Spinner />}
      </div>

      {isError && (
        <div className="alert alert--error" role="alert">
          <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
          <span>{error?.message || 'دریافت تقویم انجام نشد.'}</span>
          <button type="button" className="alert__action" onClick={() => refetch()}>
            تلاش دوباره
          </button>
        </div>
      )}

      <div className="calendar-layout">
        <section className="panel calendar-panel">
          <header className="calendar-toolbar">
            <button type="button" className="icon-btn calendar-toolbar__nav calendar-toolbar__nav--prev" onClick={() => shift(-1)} aria-label="ماه قبل">
              <ChevronRight size={20} />
            </button>

            <div className="calendar-toolbar__title">
              <h2>{grid.title}</h2>
              <p>{grid.subtitle}</p>
            </div>

            <button type="button" className="icon-btn calendar-toolbar__nav calendar-toolbar__nav--next" onClick={() => shift(1)} aria-label="ماه بعد">
              <ChevronLeft size={20} />
            </button>

            <div className="calendar-toolbar__actions">
              <Button variant="ghost" size="sm" onClick={goTomorrow}>
                فردا
              </Button>
              <Button variant="secondary" size="sm" onClick={goToday}>
                امروز
              </Button>
            </div>
          </header>

          <div className="calendar-weekdays">
            {WEEKDAYS_SHORT.map((day, index) => (
              <span key={day} className={index === 6 ? 'is-friday' : ''}>
                {day}
              </span>
            ))}
          </div>

          <div className="calendar-grid">
            {grid.weeks.flat().map((cell, index) => {
              if (!cell) return <span key={`empty-${index}`} className="cal-cell cal-cell--empty" />;

              const day = daysMap[cell.iso];
              const isSelected = cell.iso === selectedDate;
              const isTomorrow = cell.iso === tomorrow;

              return (
                <button
                  key={cell.iso}
                  type="button"
                  className={[
                    'cal-cell',
                    cell.isToday ? 'is-today' : '',
                    cell.isFriday ? 'is-friday' : '',
                    isSelected ? 'is-selected' : '',
                    isTomorrow ? 'is-tomorrow' : '',
                    day ? 'has-tasks' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  onClick={() => selectDate(cell.iso)}
                  aria-pressed={isSelected}
                  aria-label={`${weekdayName(cell.iso)} ${cell.secondaryLabel} — ${cell.primaryDay}`}
                >
                  <span className="cal-cell__head">
                    <span className="cal-cell__primary">{cell.primaryDay}</span>
                    <span className="cal-cell__secondary">{cell.secondaryLabel}</span>
                    <span className="cal-cell__secondary-short" aria-hidden="true">
                      {cell.counterpartDay} {cell.counterpartTag}
                    </span>
                  </span>

                  {day && (
                    <span className="cal-cell__foot">
                      <span className="cal-dots">
                        {PRIORITY_LIST.filter((priority) => day.priorities?.[priority.value] > 0).map((priority) => (
                          <span key={priority.value} className={`cal-dot cal-dot--${priority.value}`} />
                        ))}
                      </span>
                      <span className="cal-count u-num">{faDigits(day.total)}</span>
                    </span>
                  )}

                  {day?.overdue > 0 && <span className="cal-cell__overdue">!</span>}
                </button>
              );
            })}
          </div>

          <footer className="calendar-legend">
            {PRIORITY_LIST.map((priority) => (
              <span key={priority.value} className="calendar-legend__item">
                <span className={`cal-dot cal-dot--${priority.value}`} />
                {priority.label}
              </span>
            ))}
            <span className="calendar-legend__item calendar-legend__item--tomorrow">قاب طلایی: فردا</span>
            <span className="calendar-legend__item calendar-legend__item--dual">م = میلادی · ش = شمسی (تاریخ مقابل زیر هر روز)</span>
          </footer>
        </section>

        <aside className="panel calendar-agenda" id="calendar-agenda">
          <header className="calendar-agenda__head">
            <div>
              <span className="calendar-agenda__eyebrow">{weekdayName(selectedDate)}</span>
              <h2>{formatDualDate(selectedDate)}</h2>
              <p>{faDigits(selectedTasks.length)} تسک برای این روز</p>
            </div>
            <Button variant="secondary" size="sm" icon={Plus} onClick={() => openCreate(selectedDate)}>
              افزودن
            </Button>
          </header>

          <div className="calendar-agenda__body">
            {isLoading ? (
              <div className="drawer-loading">
                <Spinner size="lg" />
                <span>در حال دریافت تسک‌های ماه…</span>
              </div>
            ) : selectedTasks.length > 0 ? (
              <div className="task-list">
                {selectedTasks.map((task) => (
                  <TaskRow key={task.id} task={task} onOpen={(item) => setDetailTaskId(item.id)} compact />
                ))}
              </div>
            ) : (
              <EmptyState
                icon={CalendarDays}
                title="این روز خالی است"
                text="می‌توانید برای همین روز یک تسک با سررسید مشخص ثبت کنید."
                action={
                  <Button size="sm" icon={Plus} onClick={() => openCreate(selectedDate)}>
                    ثبت تسک برای این روز
                  </Button>
                }
              />
            )}
          </div>

          {selectedDay && (
            <footer className="calendar-agenda__foot">
              <span>
                <Flag size={13} />
                {PRIORITY_LIST.map((priority) => {
                  const count = selectedDay.priorities?.[priority.value] ?? 0;
                  if (!count) return null;
                  return (
                    <span key={priority.value} className="calendar-agenda__priority">
                      <span className={`cal-dot cal-dot--${priority.value}`} />
                      {faDigits(count)} {priority.label}
                    </span>
                  );
                })}
              </span>
              {selectedDay.overdue > 0 && (
                <Badge tone="danger">{faDigits(selectedDay.overdue)} عقب‌افتاده</Badge>
              )}
            </footer>
          )}
        </aside>
      </div>

      <div className="calendar-note">
        <p>
          تاریخ‌ها به‌صورت میلادی ذخیره می‌شوند و همیشه با معادل شمسی نمایش داده می‌شوند؛ نمایش ماه را می‌توانید بین شمسی و
          میلادی جابه‌جا کنید.
        </p>
      </div>

      <TaskDetailDrawer
        taskId={detailTaskId}
        open={Boolean(detailTaskId)}
        onClose={() => setDetailTaskId(null)}
        onEdit={openEdit}
      />

      <TaskFormModal
        open={formOpen}
        task={editingTask}
        defaultDate={editingTask?.due_date ?? selectedDate}
        onClose={() => {
          setFormOpen(false);
          setEditingTask(null);
        }}
        onSaved={(saved) => {
          if (!editingTask && saved?.id) setDetailTaskId(saved.id);
        }}
      />
    </>
  );
}
