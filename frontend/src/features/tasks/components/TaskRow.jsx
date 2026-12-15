import { CalendarDays, Clock3, Forward, Lock, MessageSquare, Share2, Trash2 } from 'lucide-react';

import { priorityMeta, statusMeta } from '@/entities/task/model';
import { roleLabel } from '@/entities/user/model';
import { formatDualShort, formatTime, relativeDueLabel } from '@/shared/lib/date';
import Avatar from '@/shared/ui/Avatar';
import Badge from '@/shared/ui/Badge';

export default function TaskRow({ task, onOpen, compact = false, interactive = true }) {
  const priority = priorityMeta(task.priority);
  const status = statusMeta(task.status);
  const due = relativeDueLabel(task.due_date);
  const overdue = task.is_overdue || (due.days !== null && due.days < 0 && !['done', 'canceled'].includes(task.status));

  const className = [
    'task-row',
    compact ? 'task-row--compact' : '',
    task.is_delegated ? 'task-row--delegated' : '',
    task.trashed ? 'task-row--trashed' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const content = (
    <>
      <span className={`priority-bar priority-bar--${task.priority}`} />

      <span className="task-row__body">
        <span className="task-row__top">
          <span className="task-row__title">
            {task.visibility === 'private' && <Lock size={13} className="task-row__lock" aria-label="محرمانه" />}
            {task.title}
          </span>
          <span className="task-row__badges">
            {task.is_delegated && <Badge tone="gold">واگذارشده</Badge>}
            {task.trashed && !task.is_delegated && <Badge tone="danger">حذف‌شده</Badge>}
            <Badge tone={status.tone} dot>
              {status.label}
            </Badge>
            <Badge tone={priority.tone}>{priority.label}</Badge>
          </span>
        </span>

        <span className="task-row__meta">
          {task.assignee && (
            <span className="task-row__person">
              <Avatar name={task.assignee.name} size="sm" />
              <span>
                <span className="task-row__person-name">{task.assignee.name}</span>
                <span className="task-row__person-role">
                  {task.assignee.job_title || roleLabel(task.assignee.role)}
                </span>
              </span>
            </span>
          )}

          <span className="task-row__fact">
            {task.due_time ? <Clock3 size={13} /> : <CalendarDays size={13} />}
            {task.due_date ? formatDualShort(task.due_date) : 'بدون سررسید'}
            {task.due_time ? ` · ${formatTime(task.due_time)}` : ''}
          </span>

          {task.comments_count > 0 && (
            <span className="task-row__fact">
              <MessageSquare size={13} />
              {task.comments_count}
            </span>
          )}

          {task.shares?.length > 0 && (
            <span className="task-row__fact">
              <Share2 size={13} />
              {task.shares.length} شریک
            </span>
          )}

          {task.is_delegated && task.delegated_to && (
            <span className="task-row__fact task-row__fact--delegated">
              <Forward size={13} />
              واگذار به {task.delegated_to.name}
            </span>
          )}

          {overdue && <span className="task-row__overdue">{due.text}</span>}
        </span>
      </span>
    </>
  );

  if (!interactive || !onOpen) {
    return <div className={className}>{content}</div>;
  }

  return (
    <button type="button" className={className} onClick={() => onOpen(task)}>
      {content}
    </button>
  );
}
