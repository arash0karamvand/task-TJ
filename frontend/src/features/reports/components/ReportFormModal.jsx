import { useEffect, useMemo, useState } from 'react';
import { Send } from 'lucide-react';

import { useAuth } from '@/features/auth/AuthContext';
import { usePermissions } from '@/features/auth/usePermissions';
import { useTasks } from '@/features/tasks/queries';
import { useToast } from '@/shared/ui/Toast';
import Button from '@/shared/ui/Button';
import Field from '@/shared/ui/Field';
import Input from '@/shared/ui/Input';
import Modal from '@/shared/ui/Modal';
import Select from '@/shared/ui/Select';
import Textarea from '@/shared/ui/Textarea';
import { useCreateReport } from '../queries';

const ROUTE_OPTIONS = [
  {
    value: 'manager',
    label: 'فقط مدیر مستقیم',
    hint: 'مدیر گزارش را می‌بیند و در خلاصهٔ خود به مدیرعامل می‌فرستد.',
  },
  {
    value: 'manager_and_ceo',
    label: 'مدیر و مدیرعامل',
    hint: 'گزارش هم‌زمان برای مدیر مستقیم و مدیرعامل ارسال می‌شود.',
  },
  {
    value: 'ceo_only',
    label: 'فقط مدیرعامل (مخفی از مدیر)',
    hint: 'تنها وقتی مجاز است که مدیرعامل شخصاً تسک را به شما ارجاع داده باشد یا مجوز ارسال مستقیم فعال باشد.',
  },
];

export default function ReportFormModal({ open, onClose }) {
  const { user } = useAuth();
  const { canSee } = usePermissions();
  const toast = useToast();
  const createReport = useCreateReport();

  const { data: tasks = [] } = useTasks(
    { status: '', scope: 'mine', sort: 'created_at' },
    { enabled: open && canSee('tasks') },
  );

  const [form, setForm] = useState({ title: '', body: '', task_id: '', route: 'manager' });
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});

  const managerIsOwner = !user?.manager_id || user?.manager?.role === 'owner';

  useEffect(() => {
    if (!open) return;
    setForm({ title: '', body: '', task_id: '', route: managerIsOwner ? 'ceo_only' : 'manager' });
    setError('');
    setFieldErrors({});
  }, [open, managerIsOwner]);

  const selectedTask = useMemo(
    () => tasks.find((task) => String(task.id) === String(form.task_id)),
    [tasks, form.task_id],
  );

  const ceoOnlyEligible = Boolean(user?.can_report_direct)
    || Boolean(
      selectedTask
      && selectedTask.creator?.role === 'owner'
      && Number(selectedTask.assignee_id) === Number(user?.id),
    );

  const ceoOnlyBasis = selectedTask
    && selectedTask.creator?.role === 'owner'
    && Number(selectedTask.assignee_id) === Number(user?.id)
    ? 'ارجاع مستقیم تسک توسط مدیرعامل'
    : user?.can_report_direct
      ? 'مجوز فعال ارسال مستقیم'
      : null;

  const change = (field) => (event) => {
    const value = event?.target ? event.target.value : event;
    setForm((current) => ({ ...current, [field]: value }));
    setFieldErrors((current) => ({ ...current, [field]: undefined }));
  };

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setFieldErrors({});

    if (!form.title.trim() || !form.body.trim()) {
      setFieldErrors({
        title: form.title.trim() ? undefined : ['عنوان گزارش را وارد کنید.'],
        body: form.body.trim() ? undefined : ['متن گزارش را وارد کنید.'],
      });
      return;
    }

    try {
      await createReport.mutateAsync({
        title: form.title.trim(),
        body: form.body.trim(),
        task_id: form.task_id ? Number(form.task_id) : null,
        route: managerIsOwner ? 'ceo_only' : form.route,
      });
      toast.success('گزارش ثبت و ارسال شد.');
      onClose?.();
    } catch (requestError) {
      setError(requestError.message || 'ارسال گزارش انجام نشد.');
      setFieldErrors(requestError.errors ?? {});
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="گزارش جدید"
      subtitle={
        managerIsOwner
          ? 'گزارش شما مستقیماً برای مدیرعامل ارسال می‌شود.'
          : 'مسیر ارسال گزارش را انتخاب کنید.'
      }
      wide
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={createReport.isPending}>
            انصراف
          </Button>
          <Button type="submit" form="report-form" icon={Send} loading={createReport.isPending}>
            ارسال گزارش
          </Button>
        </>
      }
    >
      <form id="report-form" className="form-grid" onSubmit={submit}>
        {error && (
          <div className="alert alert--error form-grid__full" role="alert">
            {error}
          </div>
        )}

        <Field label="عنوان گزارش" htmlFor="report-title" required error={fieldErrors.title?.[0]} className="form-grid__full">
          <Input
            id="report-title"
            value={form.title}
            onChange={change('title')}
            placeholder="مثلاً گزارش روزانهٔ فروش حضوری"
            maxLength={180}
            required
          />
        </Field>

        <Field
          label="تسک مرتبط (اختیاری)"
          htmlFor="report-task"
          hint="اگر گزارش دربارهٔ یک تسک است، آن را انتخاب کنید. ارجاع تسک از سوی مدیرعامل، مسیر «فقط مدیرعامل» را فعال می‌کند."
          error={fieldErrors.task_id?.[0]}
          className="form-grid__full"
        >
          <Select id="report-task" value={form.task_id} onChange={change('task_id')}>
            <option value="">بدون تسک مرتبط</option>
            {tasks.map((task) => (
              <option key={task.id} value={task.id}>
                {task.title}
              </option>
            ))}
          </Select>
        </Field>

        {!managerIsOwner && (
          <div className="form-grid__full">
            <span className="field__label">مسیر ارسال <span className="field__required" aria-hidden="true">*</span></span>
            <div className="route-options" role="radiogroup" aria-label="مسیر ارسال گزارش">
              {ROUTE_OPTIONS.map((option) => {
                const disabled = option.value === 'ceo_only' && !ceoOnlyEligible;
                const active = form.route === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    disabled={disabled}
                    className={`route-option ${active ? 'is-active' : ''}`}
                    onClick={() => change('route')(option.value)}
                  >
                    <span className="route-option__radio" aria-hidden="true" />
                    <span>
                      <strong>{option.label}</strong>
                      <small>
                        {disabled
                          ? 'نیازمند ارجاع تسک از سوی مدیرعامل یا فعال‌بودن مجوز ارسال مستقیم است.'
                          : option.hint}
                      </small>
                    </span>
                  </button>
                );
              })}
            </div>
            {ceoOnlyEligible && ceoOnlyBasis && (
              <p className="field__hint">مسیر «فقط مدیرعامل» فعال است: {ceoOnlyBasis}</p>
            )}
            {fieldErrors.route?.[0] && <p className="field__error">{fieldErrors.route[0]}</p>}
          </div>
        )}

        <Field label="متن گزارش" htmlFor="report-body" required error={fieldErrors.body?.[0]} className="form-grid__full">
          <Textarea
            id="report-body"
            rows={6}
            value={form.body}
            onChange={change('body')}
            placeholder="شرح کارها، نتایج و نکات مهم را بنویسید…"
            maxLength={10000}
            required
          />
        </Field>
      </form>
    </Modal>
  );
}
