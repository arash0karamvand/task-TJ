import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Building2, FileText, Paperclip, Search, Send, Users } from 'lucide-react';

import { usePermissions } from '@/features/auth/usePermissions';
import { useTasks } from '@/features/tasks/queries';
import { priorityMeta, statusMeta } from '@/entities/task/model';
import { formatDualDate } from '@/shared/lib/date';
import { useToast } from '@/shared/ui/Toast';
import Avatar from '@/shared/ui/Avatar';
import Badge from '@/shared/ui/Badge';
import Button from '@/shared/ui/Button';
import Field from '@/shared/ui/Field';
import Input from '@/shared/ui/Input';
import Modal from '@/shared/ui/Modal';
import Select from '@/shared/ui/Select';
import Textarea from '@/shared/ui/Textarea';
import { useCreateTicket, useTicketTargets, useUploadTicketAttachment } from '../queries';

const DEFAULT_CATEGORIES = [
  { value: 'sales', label: 'فروش' },
  { value: 'financial', label: 'مالی' },
  { value: 'warehouse', label: 'انبار' },
  { value: 'technical', label: 'فنی' },
  { value: 'administrative', label: 'اداری' },
  { value: 'other', label: 'سایر' },
];

const DEFAULT_PRIORITIES = [
  { value: 'low', label: 'پایین' },
  { value: 'medium', label: 'متوسط' },
  { value: 'high', label: 'بالا' },
  { value: 'urgent', label: 'فوری' },
];

function emptyForm() {
  return {
    subject: '',
    body: '',
    category: 'sales',
    priority: 'medium',
    due_date: '',
    scope: 'selected',
    department_ids: [],
    recipient_ids: [],
    task_ids: [],
  };
}

export default function TicketFormModal({ open, onClose }) {
  const { canSee } = usePermissions();
  const toast = useToast();
  const createTicket = useCreateTicket();
  const uploadAttachment = useUploadTicketAttachment();

  const { data: targets, isLoading: targetsLoading } = useTicketTargets({ enabled: open });
  const { data: tasks = [] } = useTasks(
    { status: '', sort: 'created_at', per_page: 200 },
    { enabled: open && canSee('tasks') },
  );

  const departments = targets?.departments ?? [];
  const users = targets?.users ?? [];
  const categories = targets?.categories?.length ? targets.categories : DEFAULT_CATEGORIES;
  const priorities = targets?.priorities?.length ? targets.priorities : DEFAULT_PRIORITIES;
  const canSendAll = Boolean(targets?.can_send_all);

  const [form, setForm] = useState(emptyForm);
  const [attachments, setAttachments] = useState([]);
  const [userSearch, setUserSearch] = useState('');
  const [taskSearch, setTaskSearch] = useState('');
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});

  useEffect(() => {
    if (!open) return;
    setForm(emptyForm());
    setAttachments([]);
    setUserSearch('');
    setTaskSearch('');
    setError('');
    setFieldErrors({});
  }, [open]);

  useEffect(() => {
    if (!open || !targets) return;
    setForm((current) => {
      const next = { ...current };
      if (next.category && !categories.some((item) => item.value === next.category)) {
        next.category = categories[0]?.value ?? 'other';
      }
      if (!canSendAll && next.scope === 'all') {
        next.scope = 'selected';
      }
      return next;
    });
  }, [open, targets, categories, canSendAll]);

  const selectableUsers = useMemo(() => {
    const term = userSearch.trim().toLocaleLowerCase('fa');
    return users.filter((candidate) => {
      if (!term) return true;
      return [candidate.name, candidate.job_title, candidate.department?.name, candidate.role_label]
        .filter(Boolean)
        .some((value) => String(value).toLocaleLowerCase('fa').includes(term));
    });
  }, [users, userSearch]);

  const selectableTasks = useMemo(() => {
    const term = taskSearch.trim().toLocaleLowerCase('fa');
    return tasks.filter((task) => {
      if (!term) return true;
      return String(task.title).toLocaleLowerCase('fa').includes(term);
    });
  }, [tasks, taskSearch]);

  const toggle = (field, id, limit = null) => {
    setForm((current) => {
      const exists = current[field].includes(id);
      if (!exists && limit && current[field].length >= limit) return current;
      return {
        ...current,
        [field]: exists ? current[field].filter((item) => item !== id) : [...current[field], id],
      };
    });
    setFieldErrors((current) => ({
      ...current,
      [field === 'task_ids' ? 'task_ids' : 'recipient_ids']: undefined,
    }));
  };

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setFieldErrors({});

    const errors = {};
    if (!form.subject.trim()) errors.subject = ['موضوع تیکت را وارد کنید.'];
    if (!form.body.trim()) errors.body = ['متن تیکت را وارد کنید.'];
    if (form.scope !== 'all' && form.department_ids.length === 0 && form.recipient_ids.length === 0) {
      errors.recipient_ids = ['حداقل یک بخش یا یک کاربر را به‌عنوان گیرنده انتخاب کنید.'];
    }
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    try {
      const response = await createTicket.mutateAsync({
        subject: form.subject.trim(),
        body: form.body.trim(),
        category: form.category,
        priority: form.priority,
        due_date: form.due_date || null,
        scope: form.scope,
        department_ids: form.scope === 'all' ? [] : form.department_ids,
        recipient_ids: form.scope === 'all' ? [] : form.recipient_ids,
        task_ids: form.task_ids,
      });

      const ticketId = response.data?.id;
      if (ticketId && attachments.length > 0) {
        for (const file of attachments) {
          await uploadAttachment.mutateAsync({ id: ticketId, file });
        }
      }

      toast.success('تیکت ثبت و برای گیرندگان ارسال شد.');
      onClose?.();
    } catch (requestError) {
      setError(requestError.message || 'ثبت تیکت انجام نشد.');
      setFieldErrors(requestError.errors ?? {});
    }
  };

  const recipientError = fieldErrors.recipient_ids?.[0];
  const taskError = fieldErrors.task_ids?.[0];
  const saving = createTicket.isPending || uploadAttachment.isPending;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="تیکت جدید"
      subtitle="مقصدهای مجاز بر اساس دامنهٔ تیکت شما نمایش داده می‌شود؛ در صورت مجاز بودن می‌توانید به همه ارسال کنید."
      wide
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            انصراف
          </Button>
          <Button type="submit" form="ticket-form" icon={Send} loading={saving}>
            ارسال تیکت
          </Button>
        </>
      }
    >
      <form id="ticket-form" className="form-grid" onSubmit={submit}>
        {error && (
          <div className="alert alert--error form-grid__full" role="alert">
            {error}
          </div>
        )}

        <Field label="موضوع تیکت" htmlFor="ticket-subject" required error={fieldErrors.subject?.[0]} className="form-grid__full">
          <Input
            id="ticket-subject"
            value={form.subject}
            onChange={(event) => setForm((current) => ({ ...current, subject: event.target.value }))}
            placeholder="مثلاً مغایرت فاکتور فروش حضوری"
            maxLength={180}
            required
          />
        </Field>

        <Field label="دسته" htmlFor="ticket-category" required error={fieldErrors.category?.[0]}>
          <Select
            id="ticket-category"
            value={form.category}
            onChange={(event) => setForm((current) => ({ ...current, category: event.target.value }))}
          >
            {categories.map((item) => (
              <option key={item.value} value={item.value}>{item.label}</option>
            ))}
          </Select>
        </Field>

        <Field label="اولویت" htmlFor="ticket-priority" required error={fieldErrors.priority?.[0]}>
          <Select
            id="ticket-priority"
            value={form.priority}
            onChange={(event) => setForm((current) => ({ ...current, priority: event.target.value }))}
          >
            {priorities.map((item) => (
              <option key={item.value} value={item.value}>{item.label}</option>
            ))}
          </Select>
        </Field>

        <Field
          label="مهلت رسیدگی (اختیاری)"
          htmlFor="ticket-due"
          hint={form.due_date ? formatDualDate(form.due_date) : 'تاریخ را میلادی انتخاب کنید؛ معادل شمسی نمایش داده می‌شود.'}
          error={fieldErrors.due_date?.[0]}
        >
          <Input
            id="ticket-due"
            type="date"
            dir="ltr"
            value={form.due_date}
            onChange={(event) => setForm((current) => ({ ...current, due_date: event.target.value }))}
          />
        </Field>

        {canSendAll && (
          <div className="form-grid__full picker-section">
            <span className="field__label">محدودهٔ گیرندگان</span>
            <div className="scope-options">
              <button
                type="button"
                className={`visibility-option ${form.scope === 'selected' ? 'is-active' : ''}`}
                onClick={() => setForm((current) => ({ ...current, scope: 'selected' }))}
              >
                <Users size={16} />
                <span>
                  <strong>بخش‌ها یا افراد مشخص</strong>
                  <small>انتخاب از دپارتمان‌ها و کاربران مجاز دامنهٔ شما</small>
                </span>
              </button>
              <button
                type="button"
                className={`visibility-option ${form.scope === 'all' ? 'is-active' : ''}`}
                onClick={() => setForm((current) => ({ ...current, scope: 'all' }))}
              >
                <Send size={16} />
                <span>
                  <strong>ارسال به همه</strong>
                  <small>همهٔ کاربران فعال و همهٔ دپارتمان‌ها تیکت را می‌بینند</small>
                </span>
              </button>
            </div>
          </div>
        )}

        {form.scope === 'all' ? (
          <div className="alert form-grid__full">
            <AlertTriangle size={16} />
            <span>این تیکت برای همهٔ کاربران فعال سازمان و همهٔ دپارتمان‌ها ارسال می‌شود.</span>
          </div>
        ) : (
          <>
            <div className="form-grid__full picker-section">
              <span className="field__label">
                <Building2 size={14} /> ارسال به بخش‌ها (دپارتمان‌های مجاز)
                <span className="field__required" aria-hidden="true"> *</span>
              </span>
              <p className="field__hint">
                فقط دپارتمان‌های داخل دامنهٔ تیکت شما قابل انتخاب هستند؛ همهٔ اعضای فعال هر بخش انتخاب‌شده تیکت را می‌بینند.
              </p>
              {targetsLoading ? (
                <p className="u-dim u-small">در حال دریافت دپارتمان‌های مجاز…</p>
              ) : departments.length === 0 ? (
                <p className="u-dim u-small picker-empty">دپارتمانی در دامنهٔ شما تعریف نشده است.</p>
              ) : (
                <div className="picker-grid">
                  {departments.map((department) => {
                    const checked = form.department_ids.includes(department.id);
                    return (
                      <label key={department.id} className={`pick-option ${checked ? 'is-selected' : ''}`}>
                        <input type="checkbox" checked={checked} onChange={() => toggle('department_ids', department.id)} />
                        <span className="pick-option__icon">
                          <Building2 size={15} />
                        </span>
                        <span className="u-grow">
                          <strong>
                            {department.name}{' '}
                            {department.is_own && <Badge tone="blue">بخش من</Badge>}{' '}
                            {department.is_high_priority && <Badge tone="danger">اولویت بالا</Badge>}
                          </strong>
                          <small>{department.slug}</small>
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="form-grid__full picker-section">
              <span className="field__label">
                <Users size={14} /> یا ارسال به افراد مشخص (اختیاری)
              </span>
              <div className="search-box picker-search">
                <Search size={16} />
                <input
                  className="input"
                  value={userSearch}
                  onChange={(event) => setUserSearch(event.target.value)}
                  placeholder="جست‌وجوی نام، سمت یا دپارتمان…"
                  aria-label="جست‌وجوی کاربران برای گیرنده"
                />
              </div>
              <div className="pick-list">
                {selectableUsers.length === 0 ? (
                  <p className="u-dim u-small picker-empty">کاربر مجازی در دامنهٔ شما پیدا نشد.</p>
                ) : (
                  selectableUsers.map((candidate) => {
                    const checked = form.recipient_ids.includes(candidate.id);
                    return (
                      <label key={candidate.id} className={`pick-row ${checked ? 'is-selected' : ''}`}>
                        <input type="checkbox" checked={checked} onChange={() => toggle('recipient_ids', candidate.id)} />
                        <Avatar name={candidate.name} size="sm" />
                        <span className="u-grow">
                          <strong>{candidate.name}</strong>
                          <small>
                            {candidate.job_title || candidate.role_label}
                            {candidate.department?.name ? ` · ${candidate.department.name}` : ''}
                          </small>
                        </span>
                      </label>
                    );
                  })
                )}
              </div>
              {recipientError && <p className="field__error">{recipientError}</p>}
            </div>
          </>
        )}

        <div className="form-grid__full picker-section">
          <span className="field__label">
            <FileText size={14} /> تگ‌کردن تسک‌ها (اختیاری — حداکثر ۱۰ تسک)
            {form.task_ids.length > 0 && <span className="count-pill">{form.task_ids.length}</span>}
          </span>
          {!canSee('tasks') ? (
            <p className="field__hint">برای تگ‌کردن تسک، دسترسی بخش «تسک‌ها» لازم است.</p>
          ) : (
            <>
              <div className="search-box picker-search">
                <Search size={16} />
                <input
                  className="input"
                  value={taskSearch}
                  onChange={(event) => setTaskSearch(event.target.value)}
                  placeholder="جست‌وجوی تسک برای تگ‌کردن…"
                  aria-label="جست‌وجوی تسک‌ها"
                />
              </div>
              <div className="pick-list">
                {selectableTasks.length === 0 ? (
                  <p className="u-dim u-small picker-empty">تسکی برای تگ‌کردن پیدا نشد.</p>
                ) : (
                  selectableTasks.map((task) => {
                    const checked = form.task_ids.includes(task.id);
                    const status = statusMeta(task.status);
                    const priority = priorityMeta(task.priority);
                    return (
                      <label key={task.id} className={`pick-row ${checked ? 'is-selected' : ''}`}>
                        <input type="checkbox" checked={checked} onChange={() => toggle('task_ids', task.id, 10)} />
                        <span className="u-grow">
                          <strong>{task.title}</strong>
                          <small>
                            <Badge tone={status.tone}>{status.label}</Badge>{' '}
                            <Badge tone={priority.tone}>{priority.label}</Badge>
                          </small>
                        </span>
                      </label>
                    );
                  })
                )}
              </div>
              <p className="field__hint">تسک‌های تگ‌شده در تیکت نمایش داده می‌شوند و با کلیک روی آن‌ها پنجرهٔ جزئیات تسک باز می‌شود.</p>
              {taskError && <p className="field__error">{taskError}</p>}
            </>
          )}
        </div>

        <Field label="متن تیکت" htmlFor="ticket-body" required error={fieldErrors.body?.[0]} className="form-grid__full">
          <Textarea
            id="ticket-body"
            rows={4}
            value={form.body}
            onChange={(event) => setForm((current) => ({ ...current, body: event.target.value }))}
            placeholder="شرح درخواست یا موضوع را بنویسید…"
            maxLength={5000}
            required
          />
        </Field>

        <Field
          label="پیوست‌ها (اختیاری — حداکثر ۵ فایل، هر کدام تا ۱۰ مگابایت)"
          htmlFor="ticket-files"
          error={fieldErrors.attachments?.[0]}
          className="form-grid__full"
        >
          <div className="file-input-wrap">
            <Paperclip size={15} />
            <input
              id="ticket-files"
              type="file"
              multiple
              onChange={(event) => setAttachments(Array.from(event.target.files ?? []).slice(0, 5))}
            />
          </div>
          {attachments.length > 0 && (
            <div className="attachment-chips">
              {attachments.map((file) => (
                <span key={`${file.name}-${file.size}`} className="ticket-task-chip">
                  {file.name} ({Math.ceil(file.size / 1024)} KB)
                </span>
              ))}
            </div>
          )}
        </Field>
      </form>
    </Modal>
  );
}
