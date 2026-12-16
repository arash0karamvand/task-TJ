import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, CalendarPlus, Flag, Lock, Sparkles, UserRound } from 'lucide-react';

import { PRIORITY_LIST, VISIBILITY_OPTIONS } from '@/entities/task/model';
import { roleLabel } from '@/entities/user/model';
import { useAuth } from '@/features/auth/AuthContext';
import { usePermissions } from '@/features/auth/usePermissions';
import { addDaysISO, formatDualDate, todayISO } from '@/shared/lib/date';
import { useToast } from '@/shared/ui/Toast';
import Button from '@/shared/ui/Button';
import Field from '@/shared/ui/Field';
import Input from '@/shared/ui/Input';
import Modal from '@/shared/ui/Modal';
import Select from '@/shared/ui/Select';
import Textarea from '@/shared/ui/Textarea';
import { useAssignableUsers, useCreateTask, useUpdateTask } from '../queries';

function initialState(user, task, defaultDate) {
  return {
    title: task?.title ?? '',
    description: task?.description ?? '',
    priority: task?.priority ?? 'medium',
    assignee_id: task?.assignee_id ?? user?.id ?? '',
    due_date: task?.due_date ?? defaultDate ?? '',
    due_time: task?.due_time ?? '',
    visibility: task?.visibility ?? 'department',
  };
}

export default function TaskFormModal({ open, onClose, task = null, defaultDate = '', onSaved }) {
  const { user } = useAuth();
  const { isManager } = usePermissions();
  const toast = useToast();
  const [form, setForm] = useState(() => initialState(user, task, defaultDate));
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});

  const { data: assignableUsers = [] } = useAssignableUsers({ enabled: open });
  const createTask = useCreateTask();
  const updateTask = useUpdateTask();
  const saving = createTask.isPending || updateTask.isPending;

  useEffect(() => {
    if (!open) return;
    setForm(initialState(user, task, defaultDate));
    setError('');
    setFieldErrors({});
  }, [open, task?.id, defaultDate, user?.id]);

  const assignees = useMemo(() => {
    const list = Array.isArray(assignableUsers) ? [...assignableUsers] : [];
    if (task?.assignee && !list.some((candidate) => Number(candidate.id) === Number(task.assignee_id))) {
      list.unshift(task.assignee);
    }
    return list.filter((candidate) => candidate.is_active !== false);
  }, [assignableUsers, task]);

  const change = (field) => (event) => {
    const value = event?.target ? event.target.value : event;
    setForm((current) => ({ ...current, [field]: value }));
    setFieldErrors((current) => ({ ...current, [field]: undefined }));
  };

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setFieldErrors({});

    const payload = {
      title: form.title.trim(),
      description: form.description.trim() || null,
      priority: form.priority,
      assignee_id: Number(form.assignee_id),
      due_date: form.due_date || null,
      due_time: form.due_time || null,
    };

    if (isManager) payload.visibility = form.visibility;

    try {
      const response = task
        ? await updateTask.mutateAsync({ id: task.id, payload })
        : await createTask.mutateAsync(payload);

      toast.success(task ? 'تسک به‌روزرسانی شد.' : 'تسک جدید ثبت شد.');
      onSaved?.(response.data);
      onClose?.();
    } catch (requestError) {
      setError(requestError.message || 'ثبت تسک انجام نشد.');
      setFieldErrors(requestError.errors ?? {});
    }
  };

  const today = todayISO();
  const tomorrow = addDaysISO(today, 1);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={task ? 'ویرایش تسک' : 'تسک جدید'}
      subtitle={task ? 'جزئیات تسک را اصلاح کنید.' : 'کار جدید را با اولویت و مسئول مشخص ثبت کنید.'}
      wide
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            انصراف
          </Button>
          <Button type="submit" form="task-form" loading={saving} icon={task ? Sparkles : CalendarPlus}>
            {task ? 'ذخیرهٔ تغییرات' : 'ثبت تسک'}
          </Button>
        </>
      }
    >
      <form id="task-form" className="form-grid" onSubmit={submit}>
        {error && (
          <div className="alert alert--error form-grid__full" role="alert">
            {error}
          </div>
        )}

        <Field label="عنوان تسک" htmlFor="task-title" required error={fieldErrors.title?.[0]} className="form-grid__full">
          <Input
            id="task-title"
            icon={Sparkles}
            value={form.title}
            onChange={change('title')}
            placeholder="مثلاً پیگیری سفارش حضوری مشتری"
            maxLength={180}
            required
          />
        </Field>

        <Field
          label="توضیحات"
          htmlFor="task-description"
          hint="جزئیات، انتظارات و نکات مهم برای مسئول تسک"
          error={fieldErrors.description?.[0]}
          className="form-grid__full"
        >
          <Textarea
            id="task-description"
            value={form.description}
            onChange={change('description')}
            placeholder="این کار شامل چه مراحلی است؟"
            maxLength={5000}
          />
        </Field>

        <Field label="اولویت" htmlFor="task-priority" required error={fieldErrors.priority?.[0]}>
          <Select id="task-priority" value={form.priority} onChange={change('priority')} required>
            {PRIORITY_LIST.map((priority) => (
              <option key={priority.value} value={priority.value}>
                {priority.label}
              </option>
            ))}
          </Select>
        </Field>

        <Field label="مسئول انجام" htmlFor="task-assignee" required error={fieldErrors.assignee_id?.[0]}>
          {isManager ? (
            <Select id="task-assignee" value={form.assignee_id} onChange={change('assignee_id')} required>
              <option value="">انتخاب کنید…</option>
              {assignees.map((candidate) => (
                <option key={candidate.id} value={candidate.id}>
                  {candidate.name} — {candidate.job_title || roleLabel(candidate.role)}
                </option>
              ))}
            </Select>
          ) : (
            <div className="input input--static">
              <UserRound size={16} />
              {user?.name}
            </div>
          )}
        </Field>

        <Field
          label="تاریخ سررسید (میلادی)"
          htmlFor="task-date"
          hint={form.due_date ? formatDualDate(form.due_date) : 'اختیاری — بدون تاریخ هم می‌توانید ثبت کنید.'}
          error={fieldErrors.due_date?.[0]}
        >
          <Input
            id="task-date"
            icon={CalendarDays}
            type="date"
            dir="ltr"
            value={form.due_date}
            onChange={change('due_date')}
          />
          <div className="quick-dates">
            <button type="button" onClick={() => change('due_date')(today)}>امروز</button>
            <button type="button" onClick={() => change('due_date')(tomorrow)}>فردا</button>
            <button type="button" onClick={() => change('due_date')('')}>بدون تاریخ</button>
          </div>
        </Field>

        <Field label="ساعت سررسید" htmlFor="task-time" hint="اختیاری" error={fieldErrors.due_time?.[0]}>
          <Input id="task-time" type="time" dir="ltr" value={form.due_time} onChange={change('due_time')} />
        </Field>

        {isManager && (
          <Field
            label="سطح دسترسی"
            hint="تسک محرمانه فقط برای مسئول، سازنده و مدیریت قابل مشاهده است."
            error={fieldErrors.visibility?.[0]}
            className="form-grid__full"
          >
            <div className="visibility-options">
              {VISIBILITY_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  className={`visibility-option ${form.visibility === option.value ? 'is-active' : ''}`}
                  onClick={() => change('visibility')(option.value)}
                >
                  {option.value === 'private' ? <Lock size={16} /> : <UserRound size={16} />}
                  <span>
                    <strong>{option.label}</strong>
                    <small>{option.hint}</small>
                  </span>
                </button>
              ))}
            </div>
          </Field>
        )}

        <div className="form-note form-grid__full">
          <Flag size={15} />
          هر کاربر برای خودش تسک ثبت می‌کند؛ مدیران فقط برای زیرمجموعهٔ پایین‌تر و مدیرعامل برای همه می‌تواند تسک بسازد.
        </div>
      </form>
    </Modal>
  );
}
