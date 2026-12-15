import { useEffect, useRef, useState } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  Clock3,
  Download,
  FileText,
  Forward,
  Lock,
  MessageSquare,
  Paperclip,
  Pencil,
  Send,
  Share2,
  Trash2,
  UserRound,
  Users,
  X,
} from 'lucide-react';

import { usePermissions } from '@/features/auth/usePermissions';
import { useUserOptions } from '@/features/users/queries';
import { STATUS_LIST, priorityMeta, statusMeta } from '@/entities/task/model';
import { roleLabel } from '@/entities/user/model';
import { formatDualDate, formatMoment, formatTime } from '@/shared/lib/date';
import { useToast } from '@/shared/ui/Toast';
import Avatar from '@/shared/ui/Avatar';
import Badge from '@/shared/ui/Badge';
import Button from '@/shared/ui/Button';
import ConfirmDialog from '@/shared/ui/ConfirmDialog';
import Drawer from '@/shared/ui/Drawer';
import EmptyState from '@/shared/ui/EmptyState';
import Field from '@/shared/ui/Field';
import Modal from '@/shared/ui/Modal';
import Select from '@/shared/ui/Select';
import Spinner from '@/shared/ui/Spinner';
import Textarea from '@/shared/ui/Textarea';
import { tasksApi } from '../api';
import {
  useAddComment,
  useDelegateTask,
  useDeleteAttachment,
  useDeleteComment,
  useDeleteTask,
  useShareTask,
  useTask,
  useTaskAttachments,
  useTaskComments,
  useUnshareTask,
  useUpdateTaskStatus,
  useUploadAttachment,
} from '../queries';

const ACCEPTED_FILES = '.pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx,.zip';

function MetaItem({ icon: Icon, label, children }) {
  return (
    <div className="task-meta-item">
      <span className="task-meta-item__icon">
        <Icon size={15} />
      </span>
      <span>
        <small>{label}</small>
        <strong>{children}</strong>
      </span>
    </div>
  );
}

export default function TaskDetailDrawer({ taskId, open, onClose, onEdit }) {
  const toast = useToast();
  const { user, canDelegateTo } = usePermissions();
  const { data: task, isLoading, isError, error } = useTask(taskId);
  const { data: comments = [] } = useTaskComments(taskId, open);
  const { data: attachments = [] } = useTaskAttachments(taskId, open);

  const updateStatus = useUpdateTaskStatus();
  const deleteTask = useDeleteTask();
  const addComment = useAddComment();
  const deleteComment = useDeleteComment();
  const uploadAttachment = useUploadAttachment();
  const deleteAttachment = useDeleteAttachment();
  const delegateTask = useDelegateTask();
  const shareTask = useShareTask();
  const unshareTask = useUnshareTask();
  const { data: userOptions = [] } = useUserOptions({ enabled: open && Boolean(taskId) });

  const [commentBody, setCommentBody] = useState('');
  const [downloadingId, setDownloadingId] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [delegateOpen, setDelegateOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [delegateTarget, setDelegateTarget] = useState('');
  const [shareTarget, setShareTarget] = useState('');
  const fileInput = useRef(null);

  useEffect(() => {
    setCommentBody('');
    setConfirm(null);
    setDelegateOpen(false);
    setShareOpen(false);
  }, [taskId]);

  if (!taskId) return null;

  const priority = task ? priorityMeta(task.priority) : null;
  const status = task ? statusMeta(task.status) : null;

  const changeStatus = async (nextStatus) => {
    try {
      await updateStatus.mutateAsync({ id: task.id, status: nextStatus });
      toast.success(`وضعیت تسک به «${statusMeta(nextStatus).label}» تغییر کرد.`);
    } catch (requestError) {
      toast.error(requestError.message || 'تغییر وضعیت انجام نشد.');
    }
  };

  const submitComment = async (event) => {
    event.preventDefault();
    const body = commentBody.trim();
    if (!body) return;

    try {
      await addComment.mutateAsync({ taskId: task.id, body });
      setCommentBody('');
    } catch (requestError) {
      toast.error(requestError.message || 'ثبت یادداشت انجام نشد.');
    }
  };

  const uploadFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    try {
      await uploadAttachment.mutateAsync({ taskId: task.id, file });
      toast.success('فایل پیوست شد.');
    } catch (requestError) {
      toast.error(requestError.message || 'بارگذاری فایل انجام نشد.');
    }
  };

  const downloadFile = async (attachment) => {
    setDownloadingId(attachment.id);
    try {
      const { blob, filename } = await tasksApi.downloadAttachment(attachment.id);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename || attachment.original_name;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (requestError) {
      toast.error(requestError.message || 'دریافت فایل انجام نشد.');
    } finally {
      setDownloadingId(null);
    }
  };

  const runConfirm = async () => {
    if (!confirm) return;

    try {
      if (confirm.type === 'task') {
        await deleteTask.mutateAsync(task.id);
        toast.success('تسک حذف شد.');
        onClose?.();
      } else if (confirm.type === 'comment') {
        await deleteComment.mutateAsync(confirm.item.id);
        toast.success('یادداشت حذف شد.');
      } else if (confirm.type === 'attachment') {
        await deleteAttachment.mutateAsync(confirm.item.id);
        toast.success('پیوست حذف شد.');
      }
      setConfirm(null);
    } catch (requestError) {
      toast.error(requestError.message || 'حذف انجام نشد.');
    }
  };

  const submitDelegate = async (event) => {
    event.preventDefault();
    if (!delegateTarget) return;

    try {
      await delegateTask.mutateAsync({ id: task.id, payload: { delegate_to_id: Number(delegateTarget) } });
      toast.success('تسک واگذار شد؛ نسخهٔ خط‌خوردهٔ آن در «واگذارشده‌ها» ثبت شد.');
      setDelegateOpen(false);
      onClose?.();
    } catch (requestError) {
      toast.error(requestError.message || 'واگذاری تسک انجام نشد.');
    }
  };

  const submitShare = async (event) => {
    event.preventDefault();
    if (!shareTarget) return;

    try {
      await shareTask.mutateAsync({ id: task.id, payload: { user_ids: [Number(shareTarget)] } });
      toast.success('تسک با کاربر انتخاب‌شده به اشتراک گذاشته شد.');
      setShareTarget('');
      setShareOpen(false);
    } catch (requestError) {
      toast.error(requestError.message || 'اشتراک‌گذاری انجام نشد.');
    }
  };

  const removeShare = async (userId) => {
    try {
      await unshareTask.mutateAsync({ id: task.id, userId });
      toast.success('اشتراک کاربر حذف شد.');
    } catch (requestError) {
      toast.error(requestError.message || 'حذف اشتراک انجام نشد.');
    }
  };

  const confirmLoading = deleteTask.isPending || deleteComment.isPending || deleteAttachment.isPending;

  return (
    <>
      <Drawer
        open={open}
        onClose={onClose}
        title={task ? task.title : 'جزئیات تسک'}
        subtitle={task ? `ساخته‌شده توسط ${task.creator?.name ?? '—'}` : 'در حال بارگذاری…'}
        footer={
          task && (
            <div className="drawer-actions">
              {task.can?.delegate && (
                <Button variant="secondary" size="sm" icon={Forward} onClick={() => setDelegateOpen(true)}>
                  واگذاری
                </Button>
              )}
              {task.can?.share && (
                <Button variant="secondary" size="sm" icon={Share2} onClick={() => setShareOpen(true)}>
                  اشتراک
                </Button>
              )}
              {task.can?.delete && (
                <Button
                  variant="danger"
                  size="sm"
                  icon={Trash2}
                  onClick={() => setConfirm({ type: 'task' })}
                >
                  حذف تسک
                </Button>
              )}
              {task.can?.update && (
                <Button variant="secondary" size="sm" icon={Pencil} onClick={() => onEdit?.(task)}>
                  ویرایش
                </Button>
              )}
            </div>
          )
        }
      >
        {isLoading && (
          <div className="drawer-loading">
            <Spinner size="lg" />
            <span>در حال دریافت تسک…</span>
          </div>
        )}

        {isError && (
          <div className="alert alert--error" role="alert">
            {error?.message || 'دریافت تسک انجام نشد.'}
          </div>
        )}

        {task && (
          <div className="task-detail">
            <div className="task-detail__badges">
              <Badge tone={status.tone} dot>
                {status.label}
              </Badge>
              <Badge tone={priority.tone} dot>
                اولویت {priority.label}
              </Badge>
              {task.visibility === 'private' && (
                <Badge tone="gold">
                  <Lock size={12} /> محرمانه
                </Badge>
              )}
              {task.is_overdue && <Badge tone="danger">عقب‌افتاده</Badge>}
            </div>

            <div className="task-meta-grid">
              <MetaItem icon={UserRound} label="مسئول انجام">
                {task.assignee?.name ?? '—'}
              </MetaItem>
              <MetaItem icon={Users} label="دپارتمان">
                {task.department?.name ?? '—'}
              </MetaItem>
              <MetaItem icon={CalendarDays} label="سررسید">
                {task.due_date ? formatDualDate(task.due_date) : 'بدون سررسید'}
              </MetaItem>
              <MetaItem icon={Clock3} label="ساعت">
                {task.due_time ? formatTime(task.due_time) : '—'}
              </MetaItem>
            </div>

            {(task.shares?.length > 0 || task.delegated_from) && (
              <section className="task-section">
                <div className="task-section__head">
                  <h3>
                    <Share2 size={16} /> اشتراک‌گذاری و واگذاری
                  </h3>
                </div>

                {task.delegated_from && (
                  <p className="task-origin-note">
                    این تسک از واگذاری تسک «{task.delegated_from.title}» ایجاد شده است.
                  </p>
                )}

                {task.shares?.length > 0 && (
                  <ul className="share-list">
                    {task.shares.map((share) => (
                      <li key={share.id}>
                        <Avatar name={share.user?.name} size="sm" />
                        <span className="u-grow">
                          <strong>{share.user?.name ?? 'کاربر'}</strong>
                          <small>{share.user?.job_title || roleLabel(share.user?.role)}</small>
                        </span>
                        {task.can?.share && (
                          <button
                            type="button"
                            className="icon-btn icon-btn--danger"
                            onClick={() => removeShare(share.user_id)}
                            aria-label={`حذف اشتراک ${share.user?.name}`}
                            title="حذف اشتراک"
                          >
                            <X size={15} />
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}

            <section className="task-section">
              <div className="task-section__head">
                <h3>تغییر وضعیت</h3>
                {!task.can?.update_status && <span className="u-dim u-small">فقط مسئول یا سازنده</span>}
              </div>
              <div className="status-switcher">
                {STATUS_LIST.map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    className={`status-switcher__item status-switcher__item--${item.tone} ${
                      task.status === item.value ? 'is-active' : ''
                    }`}
                    disabled={!task.can?.update_status || task.status === item.value || updateStatus.isPending}
                    onClick={() => changeStatus(item.value)}
                  >
                    {item.value === 'done' && <CheckCircle2 size={14} />}
                    {item.label}
                  </button>
                ))}
              </div>
            </section>

            <section className="task-section">
              <div className="task-section__head">
                <h3>توضیحات</h3>
              </div>
              <p className={task.description ? 'task-description' : 'task-description u-dim'}>
                {task.description || 'توضیحی برای این تسک ثبت نشده است.'}
              </p>
            </section>

            <section className="task-section">
              <div className="task-section__head">
                <h3>
                  <MessageSquare size={16} /> یادداشت‌ها
                  <span className="count-pill">{comments.length}</span>
                </h3>
              </div>

              {comments.length > 0 ? (
                <div className="comment-list">
                  {comments.map((comment) => (
                    <article key={comment.id} className="comment">
                      <Avatar name={comment.user?.name} size="sm" />
                      <div className="comment__body">
                        <div className="comment__head">
                          <strong>{comment.user?.name ?? 'کاربر'}</strong>
                          <span>{comment.user ? roleLabel(comment.user.role) : ''}</span>
                          <small>{formatMoment(comment.created_at)}</small>
                          {comment.can?.delete && (
                            <button
                              type="button"
                              className="comment__delete"
                              onClick={() => setConfirm({ type: 'comment', item: comment })}
                              aria-label="حذف یادداشت"
                            >
                              <Trash2 size={13} />
                            </button>
                          )}
                        </div>
                        <p>{comment.body}</p>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <p className="u-dim u-small">هنوز یادداشتی ثبت نشده است.</p>
              )}

              <form className="comment-form" onSubmit={submitComment}>
                <Field label="یادداشت جدید" htmlFor="comment-body" required>
                  <Textarea
                    id="comment-body"
                    rows={3}
                    value={commentBody}
                    onChange={(event) => setCommentBody(event.target.value)}
                    placeholder="گزارش پیشرفت یا نکتهٔ مهم را بنویسید…"
                    maxLength={2000}
                  />
                </Field>
                <Button
                  type="submit"
                  size="sm"
                  icon={Send}
                  loading={addComment.isPending}
                  disabled={!commentBody.trim()}
                >
                  ثبت یادداشت
                </Button>
              </form>
            </section>

            <section className="task-section">
              <div className="task-section__head">
                <h3>
                  <Paperclip size={16} /> پیوست‌ها
                  <span className="count-pill">{attachments.length}</span>
                </h3>
                <Button
                  variant="secondary"
                  size="sm"
                  icon={Paperclip}
                  loading={uploadAttachment.isPending}
                  onClick={() => fileInput.current?.click()}
                >
                  افزودن فایل
                </Button>
                <input ref={fileInput} type="file" accept={ACCEPTED_FILES} hidden onChange={uploadFile} />
              </div>

              {attachments.length > 0 ? (
                <div className="attachment-list">
                  {attachments.map((attachment) => (
                    <div key={attachment.id} className="attachment">
                      <span className="attachment__icon">
                        <FileText size={17} />
                      </span>
                      <div className="attachment__body">
                        <strong className="u-truncate">{attachment.original_name}</strong>
                        <small>
                          {attachment.human_size} · {attachment.user?.name} · {formatMoment(attachment.created_at)}
                        </small>
                      </div>
                      <button
                        type="button"
                        className="icon-btn"
                        onClick={() => downloadFile(attachment)}
                        disabled={downloadingId === attachment.id}
                        title="دریافت فایل"
                      >
                        {downloadingId === attachment.id ? <Spinner /> : <Download size={16} />}
                      </button>
                      {attachment.can?.delete && (
                        <button
                          type="button"
                          className="icon-btn icon-btn--danger"
                          onClick={() => setConfirm({ type: 'attachment', item: attachment })}
                          title="حذف پیوست"
                        >
                          <Trash2 size={15} />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState
                  icon={Paperclip}
                  title="پیوستی وجود ندارد"
                  text="فایل‌های PDF، تصویر، سند و فشرده تا ۱۰ مگابایت قابل بارگذاری است."
                />
              )}
            </section>
          </div>
        )}
      </Drawer>

      <Modal
        open={delegateOpen}
        onClose={() => setDelegateOpen(false)}
        title="واگذاری تسک"
        subtitle="تسک برای نفر انتخاب‌شده فعال می‌شود و نسخهٔ فعلی با لیبل «واگذارشده» خط می‌خورد و سافت‌دیلیت می‌شود."
        footer={
          <>
            <Button variant="ghost" onClick={() => setDelegateOpen(false)} disabled={delegateTask.isPending}>
              انصراف
            </Button>
            <Button type="submit" form="delegate-form" icon={Forward} loading={delegateTask.isPending} disabled={!delegateTarget}>
              واگذار کن
            </Button>
          </>
        }
      >
        <form id="delegate-form" className="form-grid" onSubmit={submitDelegate}>
          <Field label="واگذاری به" htmlFor="delegate-target" required className="form-grid__full" hint="فقط کاربران فعال قابل انتخاب هستند.">
            <Select id="delegate-target" value={delegateTarget} onChange={(event) => setDelegateTarget(event.target.value)} required>
              <option value="">انتخاب کنید…</option>
              {userOptions
                .filter((candidate) => candidate.is_active !== false
                  && Number(candidate.id) !== Number(user?.id)
                  && Number(candidate.id) !== Number(task?.assignee_id)
                  && canDelegateTo(candidate))
                .map((candidate) => (
                  <option key={candidate.id} value={candidate.id}>
                    {candidate.name} — {candidate.job_title || candidate.role_label}
                  </option>
                ))}
            </Select>
          </Field>
        </form>
      </Modal>

      <Modal
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        title="اشتراک‌گذاری تسک"
        subtitle="کاربر شریک می‌تواند تسک را ببیند، یادداشت بگذارد و وضعیت را تغییر دهد."
        footer={
          <>
            <Button variant="ghost" onClick={() => setShareOpen(false)} disabled={shareTask.isPending}>
              انصراف
            </Button>
            <Button type="submit" form="share-form" icon={Share2} loading={shareTask.isPending} disabled={!shareTarget}>
              افزودن شریک
            </Button>
          </>
        }
      >
        <form id="share-form" className="form-grid" onSubmit={submitShare}>
          <Field label="کاربر شریک" htmlFor="share-target" required className="form-grid__full">
            <Select id="share-target" value={shareTarget} onChange={(event) => setShareTarget(event.target.value)} required>
              <option value="">انتخاب کنید…</option>
              {userOptions
                .filter((candidate) => candidate.is_active !== false
                  && Number(candidate.id) !== Number(user?.id)
                  && Number(candidate.id) !== Number(task?.assignee_id)
                  && !(task?.shares ?? []).some((share) => Number(share.user_id) === Number(candidate.id)))
                .map((candidate) => (
                  <option key={candidate.id} value={candidate.id}>
                    {candidate.name} — {candidate.job_title || candidate.role_label}
                  </option>
                ))}
            </Select>
          </Field>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(confirm)}
        onClose={() => setConfirm(null)}
        onConfirm={runConfirm}
        loading={confirmLoading}
        title={confirm?.type === 'attachment' ? 'حذف پیوست' : confirm?.type === 'comment' ? 'حذف یادداشت' : 'حذف تسک'}
        message={
          confirm?.type === 'task'
            ? 'این تسک و همهٔ یادداشت‌ها و پیوست‌های آن حذف می‌شود. این کار قابل بازگشت نیست.'
            : confirm?.type === 'comment'
              ? 'این یادداشت حذف شود؟'
              : 'این فایل از تسک حذف شود؟'
        }
      />
    </>
  );
}
