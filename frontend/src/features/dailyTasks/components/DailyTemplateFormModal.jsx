import { useEffect, useMemo, useState } from 'react';
import { ClipboardList, Trash2 } from 'lucide-react';

import { useDepartments, useUserOptions } from '@/features/users/queries';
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
import { useCreateDailyTemplate, useDeleteDailyTemplate, useUpdateDailyTemplate } from '../queries';

const WEEKDAY_OPTIONS = [
  { value: 6, label: 'شنبه' },
  { value: 0, label: 'یکشنبه' },
  { value: 1, label: 'دوشنبه' },
  { value: 2, label: 'سه‌شنبه' },
  { value: 3, label: 'چهارشنبه' },
  { value: 4, label: 'پنجشنبه' },
  { value: 5, label: 'جمعه' },
];

function initialForm(template) {
  return {
    title: template?.title ?? '',
    description: template?.description ?? '',
    department_id: template?.department_id ?? '',
    priority: template?.priority ?? 'medium',
    is_active: template?.is_active ?? true,
    recurrence: template?.recurrence ?? 'daily',
    weekdays: template?.weekdays ?? [],
    day_of_month: template?.day_of_month ?? 1,
    assignee_mode: template?.assignee_mode ?? 'fixed',
    start_date: template?.start_date ?? '',
    end_date: template?.end_date ?? '',
    user_ids: (template?.users ?? []).map((item) => item.id),
  };
}

export default function DailyTemplateFormModal({ open, onClose, template = null }) {
  const toast = useToast();
  const { data: departments = [] } = useDepartments();
  const { data: users = [] } = useUserOptions({ enabled: open });
  const createTemplate = useCreateDailyTemplate();
  const updateTemplate = useUpdateDailyTemplate();
  const deleteTemplate = useDeleteDailyTemplate();

  const [form, setForm] = useState(() => initialForm(template));
  const [userSearch, setUserSearch] = useState('');
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});

  const saving = createTemplate.isPending || updateTemplate.isPending;

  useEffect(() => {
    if (!open) return;
    setForm(initialForm(template));
    setUserSearch('');
    setError('');
    setFieldErrors({});
  }, [open, template?.id]);

  const filteredUsers = useMemo(() => {
    const term = userSearch.trim().toLocaleLowerCase('fa');
    return users.filter((candidate) => {
      if (candidate.is_active === false) return false;
      if (!term) return true;
      return [candidate.name, candidate.job_title, candidate.department?.name]
        .filter(Boolean)
        .some((value) => String(value).toLocaleLowerCase('fa').includes(term));
    });
  }, [users, userSearch]);

  const change = (field) => (event) => {
    const value = event?.target ? (event.target.type === 'checkbox' ? event.target.checked : event.target.value) : event;
    setForm((current) => ({ ...current, [field]: value }));
    setFieldErrors((current) => ({ ...current, [field]: undefined }));
  };

  const toggleWeekday = (day) => {
    setForm((current) => {
      const exists = current.weekdays.includes(day);
      return {
        ...current,
        weekdays: exists ? current.weekdays.filter((item) => item !== day) : [...current.weekdays, day],
      };
    });
  };

  const toggleUser = (id) => {
    setForm((current) => {
      const exists = current.user_ids.includes(id);
      return {
        ...current,
        user_ids: exists ? current.user_ids.filter((item) => item !== id) : [...current.user_ids, id],
      };
    });
  };

  const moveUser = (id, direction) => {
    setForm((current) => {
      const list = [...current.user_ids];
      const index = list.indexOf(id);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= list.length) return current;
      [list[index], list[target]] = [list[target], list[index]];
      return { ...current, user_ids: list };
    });
  };

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setFieldErrors({});

    const payload = {
      title: form.title.trim(),
      description: form.description.trim() || null,
      department_id: form.department_id ? Number(form.department_id) : null,
      priority: form.priority,
      is_active: Boolean(form.is_active),
      recurrence: form.recurrence,
      weekdays: form.recurrence === 'weekly' ? form.weekdays : null,
      day_of_month: form.recurrence === 'monthly' ? Number(form.day_of_month) : null,
      assignee_mode: form.assignee_mode,
      start_date: form.start_date || null,
      end_date: form.end_date || null,
      user_ids: form.user_ids,
    };

    try {
      if (template) {
        await updateTemplate.mutateAsync({ id: template.id, payload });
        toast.success('قالب کار روزانه به‌روزرسانی شد.');
      } else {
        await createTemplate.mutateAsync(payload);
        toast.success('قالب کار روزانه ساخته شد.');
      }
      onClose?.();
    } catch (requestError) {
      setError(requestError.message || 'ذخیرهٔ قالب انجام نشد.');
      setFieldErrors(requestError.errors ?? {});
    }
  };

  const remove = async () => {
    if (!template) return;
    if (!window.confirm('این قالب و نمونه‌های آن حذف شود؟')) return;
    try {
      await deleteTemplate.mutateAsync(template.id);
      toast.success('قالب حذف شد.');
      onClose?.();
    } catch (requestError) {
      toast.error(requestError.message || 'حذف قالب انجام نشد.');
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={template ? 'ویرایش قالب کار روزانه' : 'قالب کار روزانه جدید'}
      subtitle="کارهای تکرارشونده مثل نظافت روزانه را برای افراد یا به‌صورت چرخشی تعریف کنید."
      wide
      footer={
        <>
          {template && (
            <Button type="button" variant="secondary" icon={Trash2} onClick={remove} loading={deleteTemplate.isPending}>
              حذف قالب
            </Button>
          )}
          <Button variant="ghost" onClick={onClose} disabled={saving}>انصراف</Button>
          <Button type="submit" form="daily-template-form" icon={ClipboardList} loading={saving}>
            {template ? 'ذخیرهٔ تغییرات' : 'ساخت قالب'}
          </Button>
        </>
      }
    >
      <form id="daily-template-form" className="form-grid" onSubmit={submit}>
        {error && <div className="alert alert--error form-grid__full" role="alert">{error}</div>}

        <Field label="عنوان کار" htmlFor="daily-title" required error={fieldErrors.title?.[0]} className="form-grid__full">
          <Input
            id="daily-title"
            value={form.title}
            onChange={change('title')}
            placeholder="مثلاً نظافت روزانه دفتر"
            maxLength={180}
            required
          />
        </Field>

        <Field label="توضیحات" htmlFor="daily-desc" error={fieldErrors.description?.[0]} className="form-grid__full">
          <Textarea id="daily-desc" rows={2} value={form.description} onChange={change('description')} maxLength={2000} />
        </Field>

        <Field label="دپارتمان" htmlFor="daily-dept" error={fieldErrors.department_id?.[0]}>
          <Select id="daily-dept" value={form.department_id} onChange={change('department_id')}>
            <option value="">همهٔ دپارتمان‌ها</option>
            {departments.map((department) => (
              <option key={department.id} value={department.id}>{department.name}</option>
            ))}
          </Select>
        </Field>

        <Field label="اولویت" htmlFor="daily-priority" error={fieldErrors.priority?.[0]}>
          <Select id="daily-priority" value={form.priority} onChange={change('priority')}>
            <option value="low">پایین</option>
            <option value="medium">متوسط</option>
            <option value="high">بالا</option>
          </Select>
        </Field>

        <Field label="تکرار" htmlFor="daily-recurrence" required error={fieldErrors.recurrence?.[0]}>
          <Select id="daily-recurrence" value={form.recurrence} onChange={change('recurrence')} required>
            <option value="daily">روزانه</option>
            <option value="weekly">هفتگی (روزهای مشخص)</option>
            <option value="monthly">ماهانه (روز مشخص)</option>
          </Select>
        </Field>

        <Field label="نوع تخصیص" htmlFor="daily-mode" error={fieldErrors.assignee_mode?.[0]}>
          <Select id="daily-mode" value={form.assignee_mode} onChange={change('assignee_mode')}>
            <option value="fixed">ثابت (همهٔ افراد انتخاب‌شده)</option>
            <option value="rotation">چرخشی بین افراد</option>
          </Select>
        </Field>

        {form.recurrence === 'weekly' && (
          <div className="form-grid__full picker-section">
            <span className="field__label">روزهای هفته <span className="field__required">*</span></span>
            <div className="picker-grid">
              {WEEKDAY_OPTIONS.map((day) => {
                const checked = form.weekdays.includes(day.value);
                return (
                  <label key={day.value} className={`pick-option ${checked ? 'is-selected' : ''}`}>
                    <input type="checkbox" checked={checked} onChange={() => toggleWeekday(day.value)} />
                    <span className="u-grow"><strong>{day.label}</strong></span>
                  </label>
                );
              })}
            </div>
            {fieldErrors.weekdays?.[0] && <p className="field__error">{fieldErrors.weekdays[0]}</p>}
          </div>
        )}

        {form.recurrence === 'monthly' && (
          <Field label="روز ماه (۱ تا ۳۱)" htmlFor="daily-day" required error={fieldErrors.day_of_month?.[0]}>
            <Input
              id="daily-day"
              type="number"
              min="1"
              max="31"
              dir="ltr"
              value={form.day_of_month}
              onChange={change('day_of_month')}
              required
            />
          </Field>
        )}

        <Field
          label="تاریخ شروع"
          htmlFor="daily-start"
          hint={form.start_date ? formatDualDate(form.start_date) : 'خالی = بدون محدودیت شروع'}
          error={fieldErrors.start_date?.[0]}
        >
          <Input id="daily-start" type="date" dir="ltr" value={form.start_date} onChange={change('start_date')} />
        </Field>

        <Field
          label="تاریخ پایان"
          htmlFor="daily-end"
          hint={form.end_date ? formatDualDate(form.end_date) : 'خالی = بدون پایان'}
          error={fieldErrors.end_date?.[0]}
        >
          <Input id="daily-end" type="date" dir="ltr" value={form.end_date} onChange={change('end_date')} />
        </Field>

        <label className="pick-option form-grid__full">
          <input type="checkbox" checked={form.is_active} onChange={change('is_active')} />
          <span className="u-grow">
            <strong>قالب فعال است</strong>
            <small>قالب‌های غیرفعال در جدول تولید نمی‌شوند.</small>
          </span>
        </label>

        <div className="form-grid__full picker-section">
          <span className="field__label">
            افراد مسئول <span className="field__required">*</span>
            {form.user_ids.length > 0 && <span className="count-pill">{form.user_ids.length}</span>}
          </span>
          <p className="field__hint">
            {form.assignee_mode === 'rotation'
              ? 'در حالت چرخشی، هر روز به ترتیب زیر به یک نفر می‌رسد؛ با دکمه‌های بالا/پایین ترتیب را تغییر دهید.'
              : 'همهٔ افراد انتخاب‌شده مسئول این کار روزانه هستند.'}
          </p>
          <div className="search-box picker-search">
            <input
              className="input"
              value={userSearch}
              onChange={(event) => setUserSearch(event.target.value)}
              placeholder="جست‌وجوی کاربر…"
            />
          </div>
          {form.assignee_mode === 'rotation' && form.user_ids.length > 1 && (
            <div className="attachment-chips">
              {form.user_ids.map((id, index) => {
                const candidate = users.find((item) => Number(item.id) === Number(id));
                return (
                  <span key={id} className="ticket-task-chip">
                    {index + 1}. {candidate?.name ?? id}
                    <button type="button" className="icon-btn" onClick={() => moveUser(id, -1)} title="بالا">↑</button>
                    <button type="button" className="icon-btn" onClick={() => moveUser(id, 1)} title="پایین">↓</button>
                  </span>
                );
              })}
            </div>
          )}
          <div className="pick-list" style={{ maxHeight: 220 }}>
            {filteredUsers.map((candidate) => {
              const checked = form.user_ids.includes(candidate.id);
              return (
                <label key={candidate.id} className={`pick-row ${checked ? 'is-selected' : ''}`}>
                  <input type="checkbox" checked={checked} onChange={() => toggleUser(candidate.id)} />
                  <Avatar name={candidate.name} size="sm" />
                  <span className="u-grow">
                    <strong>
                      {candidate.name}
                      {checked && form.assignee_mode === 'rotation' && (
                        <Badge tone="blue">ترتیب {form.user_ids.indexOf(candidate.id) + 1}</Badge>
                      )}
                    </strong>
                    <small>
                      {candidate.job_title || candidate.role_label}
                      {candidate.department?.name ? ` · ${candidate.department.name}` : ''}
                    </small>
                  </span>
                </label>
              );
            })}
          </div>
          {fieldErrors.user_ids?.[0] && <p className="field__error">{fieldErrors.user_ids[0]}</p>}
        </div>
      </form>
    </Modal>
  );
}
