import { useEffect, useMemo, useState } from 'react';
import { Building2, FileText, Search, Send, Users } from 'lucide-react';

import { useAuth } from '@/features/auth/AuthContext';
import { usePermissions } from '@/features/auth/usePermissions';
import { useTasks } from '@/features/tasks/queries';
import { useDepartments, useUserOptions } from '@/features/users/queries';
import { priorityMeta, statusMeta } from '@/entities/task/model';
import { useToast } from '@/shared/ui/Toast';
import Avatar from '@/shared/ui/Avatar';
import Badge from '@/shared/ui/Badge';
import Button from '@/shared/ui/Button';
import Field from '@/shared/ui/Field';
import Input from '@/shared/ui/Input';
import Modal from '@/shared/ui/Modal';
import Select from '@/shared/ui/Select';
import Textarea from '@/shared/ui/Textarea';
import { useCreateTicket } from '../queries';

export default function TicketFormModal({ open, onClose }) {
  const { user } = useAuth();
  const { canSee } = usePermissions();
  const toast = useToast();
  const createTicket = useCreateTicket();

  const { data: users = [] } = useUserOptions({ enabled: open });
  const { data: departments = [] } = useDepartments();
  const { data: tasks = [] } = useTasks(
    { status: '', sort: 'created_at', per_page: 200 },
    { enabled: open && canSee('tasks') },
  );

  const [form, setForm] = useState({
    subject: '',
    body: '',
    category: 'sales',
    priority: 'medium',
    department_ids: [],
    recipient_ids: [],
    task_ids: [],
  });
  const [userSearch, setUserSearch] = useState('');
  const [taskSearch, setTaskSearch] = useState('');
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});

  useEffect(() => {
    if (!open) return;
    setForm({
      subject: '',
      body: '',
      category: 'sales',
      priority: 'medium',
      department_ids: [],
      recipient_ids: [],
      task_ids: [],
    });
    setUserSearch('');
    setTaskSearch('');
    setError('');
    setFieldErrors({});
  }, [open]);

  const selectableUsers = useMemo(() => {
    const term = userSearch.trim().toLocaleLowerCase('fa');
    return users.filter((candidate) => {
      if (candidate.is_active === false || Number(candidate.id) === Number(user?.id)) return false;
      if (!term) return true;
      return [candidate.name, candidate.job_title, candidate.department?.name, candidate.role_label]
        .filter(Boolean)
        .some((value) => String(value).toLocaleLowerCase('fa').includes(term));
    });
  }, [users, userSearch, user?.id]);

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
    if (form.department_ids.length === 0 && form.recipient_ids.length === 0) {
      errors.recipient_ids = ['حداقل یک بخش یا یک کاربر را به‌عنوان گیرنده انتخاب کنید.'];
    }
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    try {
      await createTicket.mutateAsync({
        subject: form.subject.trim(),
        body: form.body.trim(),
        category: form.category,
        priority: form.priority,
        department_ids: form.department_ids,
        recipient_ids: form.recipient_ids,
        task_ids: form.task_ids,
      });
      toast.success('تیکت ثبت و برای گیرندگان ارسال شد.');
      onClose?.();
    } catch (requestError) {
      setError(requestError.message || 'ثبت تیکت انجام نشد.');
      setFieldErrors(requestError.errors ?? {});
    }
  };

  const recipientError = fieldErrors.recipient_ids?.[0];
  const taskError = fieldErrors.task_ids?.[0];

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="تیکت جدید"
      subtitle="تیکت را برای هر بخش یا هر همکار فعالی بفرستید و در صورت نیاز تسک‌های مرتبط را تگ کنید."
      wide
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={createTicket.isPending}>
            انصراف
          </Button>
          <Button type="submit" form="ticket-form" icon={Send} loading={createTicket.isPending}>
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
            <option value="sales">فروش</option>
            <option value="financial">مالی</option>
            <option value="other">سایر</option>
          </Select>
        </Field>

        <Field label="اولویت" htmlFor="ticket-priority" required error={fieldErrors.priority?.[0]}>
          <Select
            id="ticket-priority"
            value={form.priority}
            onChange={(event) => setForm((current) => ({ ...current, priority: event.target.value }))}
          >
            <option value="low">پایین</option>
            <option value="medium">متوسط</option>
            <option value="high">بالا</option>
          </Select>
        </Field>

        <div className="form-grid__full picker-section">
          <span className="field__label">
            <Building2 size={14} /> ارسال به بخش‌ها (دپارتمان‌ها){' '}
            <span className="field__required" aria-hidden="true">*</span>
          </span>
          <p className="field__hint">همهٔ اعضای فعال هر بخش انتخاب‌شده تیکت را می‌بینند و می‌توانند پاسخ دهند.</p>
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
                    <strong>{department.name}</strong>
                    <small>{department.users_count ?? 0} عضو فعال</small>
                  </span>
                </label>
              );
            })}
          </div>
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
              <p className="u-dim u-small picker-empty">کاربری با این مشخصات پیدا نشد.</p>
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
      </form>
    </Modal>
  );
}
