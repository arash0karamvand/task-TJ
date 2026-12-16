import { useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  MessageSquare,
  Paperclip,
  PlayCircle,
  RotateCcw,
  Send,
  Ticket as TicketIcon,
  Trash2,
  UserRound,
  Users,
} from 'lucide-react';

import { useAuth } from '@/features/auth/AuthContext';
import { usePermissions } from '@/features/auth/usePermissions';
import { useDepartments, useUserOptions } from '@/features/users/queries';
import { queryKeys } from '@/shared/api/queryKeys';
import { formatDualDate, formatMoment } from '@/shared/lib/date';
import { useToast } from '@/shared/ui/Toast';
import Avatar from '@/shared/ui/Avatar';
import Badge from '@/shared/ui/Badge';
import Button from '@/shared/ui/Button';
import Drawer from '@/shared/ui/Drawer';
import Field from '@/shared/ui/Field';
import Select from '@/shared/ui/Select';
import Spinner from '@/shared/ui/Spinner';
import Textarea from '@/shared/ui/Textarea';
import { ticketsApi } from '../api';
import {
  useCloseTicket,
  useDeleteTicketAttachment,
  usePassTicket,
  useReplyTicket,
  useTicket,
  useUpdateTicketStatus,
} from '../queries';

const STATUS_TONES = { open: 'blue', in_progress: 'amber', answered: 'green', closed: 'gray' };
const PRIORITY_TONES = { urgent: 'danger', high: 'danger', medium: 'amber', low: 'gray' };

function AttachmentList({ attachments = [], canDelete, onDownload, onDelete, deletingId }) {
  if (attachments.length === 0) return null;

  return (
    <div className="ticket-attachments">
      {attachments.map((attachment) => (
        <span key={attachment.id} className="ticket-attachment">
          <Paperclip size={13} />
          <span className="u-grow">{attachment.original_name}</span>
          <button type="button" className="icon-btn" onClick={() => onDownload(attachment.id)} title="دانلود پیوست">
            <Download size={14} />
          </button>
          {canDelete(attachment) && (
            <button
              type="button"
              className="icon-btn"
              onClick={() => onDelete(attachment.id)}
              disabled={deletingId === attachment.id}
              title="حذف پیوست"
            >
              <Trash2 size={14} />
            </button>
          )}
        </span>
      ))}
    </div>
  );
}

export default function TicketDetailDrawer({ ticketId, open, onClose, onOpenTask }) {
  const { user } = useAuth();
  const { isOwner } = usePermissions();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { data: ticket, isLoading, isError, error } = useTicket(open ? ticketId : null);
  const replyTicket = useReplyTicket();
  const closeTicket = useCloseTicket();
  const passTicket = usePassTicket();
  const updateStatus = useUpdateTicketStatus();
  const deleteAttachment = useDeleteTicketAttachment();

  const { data: departments = [] } = useDepartments();
  const { data: users = [] } = useUserOptions({ enabled: open });

  const [replyBody, setReplyBody] = useState('');
  const [replyFiles, setReplyFiles] = useState([]);
  const [passOpen, setPassOpen] = useState(false);
  const [passForm, setPassForm] = useState({ to_all: false, to_user_ids: [], to_department_ids: [], note: '' });
  const [passError, setPassError] = useState('');
  const [userSearch, setUserSearch] = useState('');

  useEffect(() => {
    setReplyBody('');
    setReplyFiles([]);
    setPassOpen(false);
    setPassForm({ to_all: false, to_user_ids: [], to_department_ids: [], note: '' });
    setPassError('');
    setUserSearch('');
  }, [ticketId]);

  useEffect(() => {
    if (ticket?.id) {
      queryClient.invalidateQueries({ queryKey: queryKeys.notifications });
    }
  }, [ticket?.id, queryClient]);

  const passableUsers = useMemo(() => {
    const term = userSearch.trim().toLocaleLowerCase('fa');
    return users.filter((candidate) => {
      if (candidate.is_active === false || Number(candidate.id) === Number(user?.id)) return false;
      if (!term) return true;
      return [candidate.name, candidate.job_title, candidate.department?.name]
        .filter(Boolean)
        .some((value) => String(value).toLocaleLowerCase('fa').includes(term));
    });
  }, [users, userSearch, user?.id]);

  const canDeleteAttachment = (attachment) => isOwner
    || Number(attachment.user_id) === Number(user?.id)
    || Number(ticket?.creator_id) === Number(user?.id);

  const downloadAttachment = async (attachmentId) => {
    try {
      const { blob, filename } = await ticketsApi.downloadAttachment(attachmentId);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (requestError) {
      toast.error(requestError.message || 'دانلود پیوست انجام نشد.');
    }
  };

  const removeAttachment = async (attachmentId) => {
    if (!window.confirm('این پیوست حذف شود؟')) return;
    try {
      await deleteAttachment.mutateAsync(attachmentId);
      toast.success('پیوست حذف شد.');
    } catch (requestError) {
      toast.error(requestError.message || 'حذف پیوست انجام نشد.');
    }
  };

  const submitReply = async (event) => {
    event.preventDefault();
    const body = replyBody.trim();
    if (!body) return;

    try {
      await replyTicket.mutateAsync({ id: ticket.id, body, files: replyFiles });
      setReplyBody('');
      setReplyFiles([]);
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

  const changeStatus = async (status) => {
    try {
      await updateStatus.mutateAsync({ id: ticket.id, status });
      toast.success('وضعیت تیکت تغییر کرد.');
    } catch (requestError) {
      toast.error(requestError.message || 'تغییر وضعیت انجام نشد.');
    }
  };

  const togglePassList = (field, id) => {
    setPassForm((current) => {
      const exists = current[field].includes(id);
      return {
        ...current,
        [field]: exists ? current[field].filter((item) => item !== id) : [...current[field], id],
      };
    });
    setPassError('');
  };

  const submitPass = async (event) => {
    event.preventDefault();
    setPassError('');
    if (!passForm.to_all && passForm.to_user_ids.length === 0 && passForm.to_department_ids.length === 0) {
      setPassError('حداقل یک کاربر یا دپارتمان را برای پاس‌دادن انتخاب کنید.');
      return;
    }

    try {
      await passTicket.mutateAsync({
        id: ticket.id,
        payload: {
          to_all: passForm.to_all,
          to_user_ids: passForm.to_all ? [] : passForm.to_user_ids,
          to_department_ids: passForm.to_all ? [] : passForm.to_department_ids,
          note: passForm.note.trim() || null,
        },
      });
      setPassOpen(false);
      setPassForm({ to_all: false, to_user_ids: [], to_department_ids: [], note: '' });
      toast.success('تیکت پاس داده شد.');
    } catch (requestError) {
      setPassError(requestError.message || 'پاس‌دادن تیکت انجام نشد.');
    }
  };

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={ticket?.subject || 'جزئیات تیکت'}
      subtitle={ticket ? `${ticket.code ? `${ticket.code} · ` : ''}ایجادشده توسط ${ticket.creator?.name ?? '—'} · ${formatMoment(ticket.created_at)}` : 'در حال دریافت تیکت…'}
      footer={
        ticket ? (
          <div className="drawer-actions">
            {ticket.can?.pass && (
              <Button
                variant="secondary"
                size="sm"
                icon={ArrowLeftRight}
                onClick={() => setPassOpen((current) => !current)}
              >
                {passOpen ? 'بستن فرم پاس‌دادن' : 'پاس‌دادن تیکت'}
              </Button>
            )}
            {ticket.can?.change_status && ticket.status !== 'in_progress' && ticket.status !== 'closed' && (
              <Button variant="secondary" size="sm" icon={PlayCircle} onClick={() => changeStatus('in_progress')}>
                در حال بررسی
              </Button>
            )}
            {ticket.can?.change_status && ticket.status === 'in_progress' && (
              <Button variant="secondary" size="sm" icon={RotateCcw} onClick={() => changeStatus('open')}>
                بازگشت به باز
              </Button>
            )}
            {ticket.can?.close && ticket.status !== 'closed' && (
              <Button variant="secondary" size="sm" icon={CheckCircle2} onClick={closeTicketNow} loading={closeTicket.isPending}>
                بستن تیکت
              </Button>
            )}
            {ticket.can?.change_status && ticket.status === 'closed' && (
              <Button variant="secondary" size="sm" icon={RotateCcw} onClick={() => changeStatus('open')}>
                بازکردن تیکت
              </Button>
            )}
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
          {passOpen && ticket.can?.pass && (
            <form className="panel ticket-pass-panel" onSubmit={submitPass}>
              <div className="panel__head">
                <div className="panel__title">
                  <span className="panel__icon"><ArrowLeftRight size={16} /></span>
                  <div>
                    <h2>پاس‌دادن تیکت</h2>
                    <p>می‌توانید تیکت را در هر مرحله به هر فرد، هر دپارتمان یا همه پاس دهید؛ گیرندگان قبلی همچنان تیکت را می‌بینند.</p>
                  </div>
                </div>
              </div>
              <label className="pick-option">
                <input
                  type="checkbox"
                  checked={passForm.to_all}
                  onChange={(event) => setPassForm((current) => ({ ...current, to_all: event.target.checked }))}
                />
                <span className="u-grow">
                  <strong>پاس به همهٔ کاربران و دپارتمان‌ها</strong>
                </span>
              </label>
              {!passForm.to_all && (
                <>
                  <div className="picker-section">
                    <span className="field__label"><Users size={14} /> کاربران</span>
                    <div className="search-box picker-search">
                      <input
                        className="input"
                        value={userSearch}
                        onChange={(event) => setUserSearch(event.target.value)}
                        placeholder="جست‌وجوی کاربر…"
                      />
                    </div>
                    <div className="pick-list ticket-pass-list">
                      {passableUsers.map((candidate) => {
                        const checked = passForm.to_user_ids.includes(candidate.id);
                        return (
                          <label key={candidate.id} className={`pick-row ${checked ? 'is-selected' : ''}`}>
                            <input type="checkbox" checked={checked} onChange={() => togglePassList('to_user_ids', candidate.id)} />
                            <Avatar name={candidate.name} size="sm" />
                            <span className="u-grow">
                              <strong>{candidate.name}</strong>
                              <small>{candidate.job_title || candidate.role_label}{candidate.department?.name ? ` · ${candidate.department.name}` : ''}</small>
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                  <div className="picker-section">
                    <span className="field__label"><TicketIcon size={14} /> دپارتمان‌ها</span>
                    <div className="picker-grid">
                      {departments.map((department) => {
                        const checked = passForm.to_department_ids.includes(department.id);
                        return (
                          <label key={department.id} className={`pick-option ${checked ? 'is-selected' : ''}`}>
                            <input type="checkbox" checked={checked} onChange={() => togglePassList('to_department_ids', department.id)} />
                            <span className="u-grow"><strong>{department.name}</strong></span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}
              <Field label="یادداشت انتقال (اختیاری)" htmlFor="ticket-pass-note">
                <Textarea
                  id="ticket-pass-note"
                  rows={2}
                  value={passForm.note}
                  onChange={(event) => setPassForm((current) => ({ ...current, note: event.target.value }))}
                  placeholder="توضیح کوتاه برای گیرندهٔ بعدی…"
                  maxLength={2000}
                />
              </Field>
              {passError && <p className="field__error">{passError}</p>}
              <div className="drawer-actions">
                <Button type="submit" size="sm" icon={Send} loading={passTicket.isPending}>ثبت پاس‌دادن</Button>
              </div>
            </form>
          )}

          <div className="task-detail__badges">
            <Badge tone={STATUS_TONES[ticket.status] ?? 'gray'} dot>
              {ticket.status_label}
            </Badge>
            <Badge tone="gray">{ticket.category_label}</Badge>
            <Badge tone={PRIORITY_TONES[ticket.priority] ?? 'amber'}>
              اولویت {ticket.priority_label}
            </Badge>
            {ticket.scope === 'all' && <Badge tone="amber">همه کاربران و بخش‌ها</Badge>}
            {ticket.due_date && (
              <Badge tone="gray">
                <Clock size={12} /> مهلت: {formatDualDate(ticket.due_date)}
              </Badge>
            )}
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
                <small>گیرندگان (شامل گیرندگان قبلی)</small>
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
            <AttachmentList
              attachments={ticket.attachments ?? []}
              canDelete={canDeleteAttachment}
              onDownload={downloadAttachment}
              onDelete={removeAttachment}
              deletingId={deleteAttachment.variables}
            />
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
                  <button key={task.id} type="button" className="ticket-task" onClick={() => onOpenTask?.(task.id)}>
                    <span className="ticket-task__icon"><FileText size={15} /></span>
                    <span className="u-grow">
                      <strong>{task.title}</strong>
                      <small>
                        <Badge tone={task.status === 'done' ? 'green' : task.status === 'in_progress' ? 'blue' : 'gray'}>{task.status_label}</Badge>{' '}
                        <Badge tone={task.priority === 'urgent' ? 'danger' : task.priority === 'high' ? 'amber' : 'gray'}>{task.priority_label}</Badge>
                      </small>
                    </span>
                    <span className="ticket-task__open">بازکردن</span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {((ticket.transfers ?? []).length > 0 || (ticket.events ?? []).length > 0) && (
            <section className="task-section">
              <div className="task-section__head">
                <h3><ArrowLeftRight size={16} /> تاریخچه و انتقال‌ها</h3>
              </div>
              {(ticket.transfers ?? []).length > 0 && (
                <div className="ticket-timeline">
                  {ticket.transfers.map((transfer) => (
                    <div key={`transfer-${transfer.id}`} className="ticket-timeline__item">
                      <strong>{transfer.from_user?.name ?? '—'}</strong>
                      <span>←</span>
                      <span>
                        {transfer.to_all
                          ? 'همهٔ کاربران و دپارتمان‌ها'
                          : [transfer.toUser?.name, transfer.toDepartment?.name ? `بخش ${transfer.toDepartment.name}` : null].filter(Boolean).join('، ') || '—'}
                      </span>
                      <small>{formatMoment(transfer.created_at)}</small>
                      {transfer.note && <p>{transfer.note}</p>}
                    </div>
                  ))}
                </div>
              )}
              {(ticket.events ?? []).length > 0 && (
                <div className="ticket-events">
                  {ticket.events.map((event) => (
                    <div key={`event-${event.id}`} className="ticket-event">
                      <span className="ticket-event__dot" />
                      <div>
                        <strong>{event.description || event.type}</strong>
                        <small>{event.user?.name ? `${event.user.name} · ` : ''}{formatMoment(event.created_at)}</small>
                      </div>
                    </div>
                  ))}
                </div>
              )}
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
                      <AttachmentList
                        attachments={reply.attachments ?? []}
                        canDelete={canDeleteAttachment}
                        onDownload={downloadAttachment}
                        onDelete={removeAttachment}
                        deletingId={deleteAttachment.variables}
                      />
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
                <div className="ticket-reply-files">
                  <label className="file-input-wrap">
                    <Paperclip size={14} />
                    <input
                      type="file"
                      multiple
                      onChange={(event) => setReplyFiles(Array.from(event.target.files ?? []).slice(0, 5))}
                    />
                  </label>
                  {replyFiles.length > 0 && <small className="u-dim">{replyFiles.length} فایل انتخاب شد</small>}
                </div>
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
