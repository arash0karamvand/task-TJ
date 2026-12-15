import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, FileText, MessageSquare, Send, Ticket as TicketIcon, UserRound } from 'lucide-react';

import { queryKeys } from '@/shared/api/queryKeys';
import { formatMoment } from '@/shared/lib/date';
import { useToast } from '@/shared/ui/Toast';
import Avatar from '@/shared/ui/Avatar';
import Badge from '@/shared/ui/Badge';
import Button from '@/shared/ui/Button';
import Drawer from '@/shared/ui/Drawer';
import Field from '@/shared/ui/Field';
import Spinner from '@/shared/ui/Spinner';
import Textarea from '@/shared/ui/Textarea';
import { useCloseTicket, useReplyTicket, useTicket } from '../queries';

const STATUS_TONES = { open: 'blue', answered: 'green', closed: 'gray' };

export default function TicketDetailDrawer({ ticketId, open, onClose, onOpenTask }) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const { data: ticket, isLoading, isError, error } = useTicket(open ? ticketId : null);
  const replyTicket = useReplyTicket();
  const closeTicket = useCloseTicket();
  const [replyBody, setReplyBody] = useState('');

  useEffect(() => {
    setReplyBody('');
  }, [ticketId]);

  useEffect(() => {
    if (ticket?.id) {
      queryClient.invalidateQueries({ queryKey: queryKeys.notifications });
    }
  }, [ticket?.id, queryClient]);

  const submitReply = async (event) => {
    event.preventDefault();
    const body = replyBody.trim();
    if (!body) return;

    try {
      await replyTicket.mutateAsync({ id: ticket.id, body });
      setReplyBody('');
      toast.success('پاسخ ثبت شد.');
    } catch (requestError) {
      toast.error(requestError.message || 'ثبت پاسخ انجام نشد.');
    }
  };

  const closeTicketNow = async () => {
    try {
      await closeTicket.mutateAsync(ticket.id);
      toast.success('تیکت بسته شد.');
    } catch (requestError) {
      toast.error(requestError.message || 'بستن تیکت انجام نشد.');
    }
  };

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={ticket?.subject || 'جزئیات تیکت'}
      subtitle={ticket ? `ایجادشده توسط ${ticket.creator?.name ?? '—'} · ${formatMoment(ticket.created_at)}` : 'در حال دریافت تیکت…'}
      footer={
        ticket?.can?.close ? (
          <div className="drawer-actions">
            <Button variant="secondary" size="sm" icon={CheckCircle2} onClick={closeTicketNow} loading={closeTicket.isPending}>
              بستن تیکت
            </Button>
          </div>
        ) : null
      }
    >
      {isLoading && (
        <div className="drawer-loading">
          <Spinner size="lg" />
          <span>در حال دریافت تیکت…</span>
        </div>
      )}

      {isError && (
        <div className="alert alert--error" role="alert">
          <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
          <span>{error?.message || 'دریافت تیکت انجام نشد.'}</span>
        </div>
      )}

      {ticket && (
        <div className="task-detail">
          <div className="task-detail__badges">
            <Badge tone={STATUS_TONES[ticket.status] ?? 'gray'} dot>
              {ticket.status_label}
            </Badge>
            <Badge tone="gray">{ticket.category_label}</Badge>
            <Badge tone={ticket.priority === 'high' ? 'danger' : ticket.priority === 'low' ? 'gray' : 'amber'}>
              اولویت {ticket.priority_label}
            </Badge>
          </div>

          <div className="task-meta-grid">
            <div className="task-meta-item">
              <span className="task-meta-item__icon">
                <UserRound size={15} />
              </span>
              <span>
                <small>فرستنده</small>
                <strong>{ticket.creator?.name ?? '—'}</strong>
              </span>
            </div>
            <div className="task-meta-item">
              <span className="task-meta-item__icon">
                <TicketIcon size={15} />
              </span>
              <span>
                <small>گیرندگان</small>
                <strong>
                  {[
                    ...(ticket.departments ?? []).map((department) => `بخش ${department.name}`),
                    ...(ticket.recipients ?? []).map((item) => item.user?.name).filter(Boolean),
                  ].join('، ') || '—'}
                </strong>
              </span>
            </div>
          </div>

          <section className="task-section">
            <div className="task-section__head">
              <h3>متن تیکت</h3>
            </div>
            <p className="task-description report-body">{ticket.body}</p>
          </section>

          {(ticket.tasks ?? []).length > 0 && (
            <section className="task-section">
              <div className="task-section__head">
                <h3>
                  <FileText size={16} /> تسک‌های تگ‌شده
                  <span className="count-pill">{ticket.tasks.length}</span>
                </h3>
                <span className="u-dim u-small">برای بازکردن جزئیات، روی تسک کلیک کنید</span>
              </div>
              <div className="ticket-tasks">
                {ticket.tasks.map((task) => (
                  <button
                    key={task.id}
                    type="button"
                    className="ticket-task"
                    onClick={() => onOpenTask?.(task.id)}
                  >
                    <span className="ticket-task__icon">
                      <FileText size={15} />
                    </span>
                    <span className="u-grow">
                      <strong>{task.title}</strong>
                      <small>
                        <Badge tone={task.status === 'done' ? 'green' : task.status === 'in_progress' ? 'blue' : 'gray'}>
                          {task.status_label}
                        </Badge>{' '}
                        <Badge tone={task.priority === 'urgent' ? 'danger' : task.priority === 'high' ? 'amber' : 'gray'}>
                          {task.priority_label}
                        </Badge>
                      </small>
                    </span>
                    <span className="ticket-task__open">بازکردن</span>
                  </button>
                ))}
              </div>
            </section>
          )}

          <section className="task-section">
            <div className="task-section__head">
              <h3>
                <MessageSquare size={16} /> گفت‌وگو
                <span className="count-pill">{(ticket.replies ?? []).length}</span>
              </h3>
            </div>

            {(ticket.replies ?? []).length > 0 ? (
              <div className="comment-list">
                {ticket.replies.map((reply) => (
                  <article key={reply.id} className="comment">
                    <Avatar name={reply.user?.name} size="sm" />
                    <div className="comment__body">
                      <div className="comment__head">
                        <strong>{reply.user?.name ?? 'کاربر'}</strong>
                        <span>{reply.user?.role_label}</span>
                        <small>{formatMoment(reply.created_at)}</small>
                      </div>
                      <p>{reply.body}</p>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <p className="u-dim u-small">هنوز پاسخی ثبت نشده است.</p>
            )}

            {ticket.can?.reply ? (
              <form className="comment-form" onSubmit={submitReply}>
                <Field label="پاسخ جدید" htmlFor="ticket-reply" required>
                  <Textarea
                    id="ticket-reply"
                    rows={3}
                    value={replyBody}
                    onChange={(event) => setReplyBody(event.target.value)}
                    placeholder="پاسخ یا توضیح خود را بنویسید…"
                    maxLength={5000}
                  />
                </Field>
                <Button type="submit" size="sm" icon={Send} loading={replyTicket.isPending} disabled={!replyBody.trim()}>
                  ثبت پاسخ
                </Button>
              </form>
            ) : (
              <p className="u-dim u-small">این تیکت بسته شده است.</p>
            )}
          </section>
        </div>
      )}
    </Drawer>
  );
}
