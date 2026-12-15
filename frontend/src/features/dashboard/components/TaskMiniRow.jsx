import { CalendarDays, Clock3, UserRound } from 'lucide-react';

import { priorityMeta, statusMeta } from '@/entities/task/model';
import { formatDualShort, formatTime, relativeDueLabel } from '@/shared/lib/date';
import Badge from '@/shared/ui/Badge';

export default function TaskMiniRow({ task }) {
  const priority = priorityMeta(task.priority);
  const status = statusMeta(task.status);
  const due = relativeDueLabel(task.due_date);

  return (
    <article className="task-mini">
      <span className={`priority-bar priority-bar--${task.priority}`} />
      <div className="task-mini__body">
        <div className="task-mini__top">
          <strong className="task-mini__title">{task.title}</strong>
          <Badge tone={status.tone} dot>
            {status.label}
          </Badge>
        </div>
        <div className="task-mini__meta">
          <span className="u-row">
            <UserRound size={13} />
            {task.assignee?.name ?? '—'}
          </span>
          <span className="u-row">
            {task.due_time ? <Clock3 size={13} /> : <CalendarDays size={13} />}
            {task.due_date ? formatDualShort(task.due_date) : 'بدون سررسید'}
            {task.due_time ? ` · ${formatTime(task.due_time)}` : ''}
          </span>
          <Badge tone={priority.tone} dot>
            {priority.label}
          </Badge>
          {task.due_date && !['done', 'canceled'].includes(task.status) && due.days < 0 && (
            <span className="task-mini__overdue">{due.text}</span>
          )}
        </div>
      </div>
    </article>
  );
}
