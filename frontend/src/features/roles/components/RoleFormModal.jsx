import { useEffect, useState } from 'react';
import { ShieldCheck, UserCog } from 'lucide-react';

import { ASSIGNABLE_SECTIONS } from '@/entities/user/model';
import { useToast } from '@/shared/ui/Toast';
import Button from '@/shared/ui/Button';
import Field from '@/shared/ui/Field';
import Input from '@/shared/ui/Input';
import Modal from '@/shared/ui/Modal';
import Textarea from '@/shared/ui/Textarea';
import { useCreateRole, useUpdateRole } from '../queries';

function initialState(role) {
  const permissions = (role?.permissions ?? ['dashboard', 'tasks', 'calendar', 'org', 'reports']).filter(
    (item) => item !== 'users',
  );

  return {
    name: role?.name ?? '',
    slug: role?.slug ?? '',
    description: role?.description ?? '',
    is_manager: Boolean(role?.is_manager),
    can_create_tickets: Boolean(role?.can_create_tickets),
    permissions,
  };
}

export default function RoleFormModal({ open, onClose, role = null }) {
  const toast = useToast();
  const createRole = useCreateRole();
  const updateRole = useUpdateRole();
  const [form, setForm] = useState(() => initialState(role));
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});

  const saving = createRole.isPending || updateRole.isPending;

  useEffect(() => {
    if (!open) return;
    setForm(initialState(role));
    setError('');
    setFieldErrors({});
  }, [open, role?.id]);

  const togglePermission = (section) => {
    if (section === 'people' && !form.is_manager) return;
    setForm((current) => ({
      ...current,
      permissions: current.permissions.includes(section)
        ? current.permissions.filter((item) => item !== section)
        : [...current.permissions, section],
    }));
  };

  const toggleManager = (event) => {
    const isManager = event.target.checked;
    setForm((current) => ({
      ...current,
      is_manager: isManager,
      permissions: isManager ? current.permissions : current.permissions.filter((item) => item !== 'people'),
    }));
  };

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setFieldErrors({});

    const payload = {
      name: form.name.trim(),
      description: form.description.trim() || null,
      is_manager: Boolean(form.is_manager),
      can_create_tickets: Boolean(form.can_create_tickets),
      permissions: form.permissions,
    };

    if (!role?.is_system) {
      payload.slug = form.slug.trim() || null;
    }

    try {
      const response = role
        ? await updateRole.mutateAsync({ id: role.id, payload })
        : await createRole.mutateAsync(payload);

      toast.success(role ? 'نقش به‌روزرسانی شد.' : 'نقش جدید ساخته شد.');
      onClose?.(response.data);
    } catch (requestError) {
      setError(requestError.message || 'ذخیرهٔ نقش انجام نشد.');
      setFieldErrors(requestError.errors ?? {});
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={role ? 'ویرایش نقش' : 'نقش جدید'}
      subtitle="نقش‌ها ماژولار هستند: هر نقش مجموعه‌ای از دسترسی‌ها و ویژگی‌ها را تعریف می‌کند و می‌توان چند نقش را هم‌زمان به یک کاربر داد."
      wide
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            انصراف
          </Button>
          <Button type="submit" form="role-form" icon={ShieldCheck} loading={saving}>
            {role ? 'ذخیرهٔ تغییرات' : 'ساخت نقش'}
          </Button>
        </>
      }
    >
      <form id="role-form" className="form-grid" onSubmit={submit}>
        {error && (
          <div className="alert alert--error form-grid__full" role="alert">
            {error}
          </div>
        )}

        {role?.is_owner_role && (
          <div className="form-note form-grid__full">
            <ShieldCheck size={15} />
            نقش «مدیرعامل» نقش سیستمی و ثابت است و قابل ویرایش یا حذف نیست.
          </div>
        )}

        <Field label="نام نقش" htmlFor="role-name" required error={fieldErrors.name?.[0]}>
          <Input
            id="role-name"
            value={form.name}
            onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
            placeholder="مثلاً سرپرست فروش آنلاین"
            maxLength={120}
            required
            disabled={role?.is_owner_role}
          />
        </Field>

        <Field
          label="شناسهٔ لاتین (اختیاری)"
          htmlFor="role-slug"
          hint={role?.is_system ? 'شناسهٔ نقش‌های سیستمی قابل تغییر نیست.' : 'برای استفادهٔ داخلی و API؛ اگر خالی بماند خودکار ساخته می‌شود.'}
          error={fieldErrors.slug?.[0]}
        >
          <Input
            id="role-slug"
            dir="ltr"
            value={form.slug}
            onChange={(event) => setForm((current) => ({ ...current, slug: event.target.value }))}
            placeholder="online-sales-lead"
            maxLength={120}
            disabled={role?.is_system}
          />
        </Field>

        <Field label="توضیحات" htmlFor="role-description" error={fieldErrors.description?.[0]} className="form-grid__full">
          <Textarea
            id="role-description"
            rows={2}
            value={form.description}
            onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
            placeholder="این نقش چه مسئولیت‌هایی دارد؟"
            maxLength={255}
          />
        </Field>

        <label className="switch-row" htmlFor="role-manager">
          <span>
            <strong>نقش مدیریتی (مدیر شاخه)</strong>
            <small>مشاهدهٔ زیرمجموعه‌ها، دسترسی به «افراد»، خلاصهٔ گزارش‌ها و دامنهٔ دید شاخه‌ای.</small>
          </span>
          <input
            id="role-manager"
            type="checkbox"
            checked={form.is_manager}
            onChange={toggleManager}
            disabled={role?.is_owner_role}
          />
          <span className="switch" aria-hidden="true" />
        </label>

        <label className="switch-row" htmlFor="role-tickets">
          <span>
            <strong>امکان ایجاد تیکت برای مدیران</strong>
            <small>مخصوص نقش‌های مالی/پشتیبانی مثل حسابدار؛ سایر کاربران فقط تیکت‌های مربوط به خود را می‌بینند.</small>
          </span>
          <input
            id="role-tickets"
            type="checkbox"
            checked={form.can_create_tickets}
            onChange={(event) => setForm((current) => ({ ...current, can_create_tickets: event.target.checked }))}
            disabled={role?.is_owner_role}
          />
          <span className="switch" aria-hidden="true" />
        </label>

        <div className="form-grid__full section-access">
          <div className="section-access__head">
            <strong>دسترسی بخش‌ها</strong>
            <small>
              کاربران دارای این نقش، این بخش‌ها را می‌بینند (اجتماع دسترسی همهٔ نقش‌های کاربر). «مدیریت کاربران» فقط مخصوص مدیرعامل است و «افراد» فقط برای نقش‌های مدیریتی فعال می‌شود.
            </small>
          </div>
          <div className="section-grid">
            {ASSIGNABLE_SECTIONS.map((section) => {
              const checked = form.permissions.includes(section.value);
              const disabled = role?.is_owner_role || (section.value === 'people' && !form.is_manager);
              return (
                <label
                  key={section.value}
                  className={`section-option ${checked ? 'is-selected' : ''} ${disabled ? 'is-disabled' : ''}`}
                  title={section.value === 'people' && !form.is_manager ? 'برای فعال‌شدن، نقش مدیریتی را روشن کنید.' : undefined}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={disabled}
                    onChange={() => togglePermission(section.value)}
                  />
                  <span>
                    <strong>{section.label}</strong>
                    <small>{section.hint}</small>
                  </span>
                </label>
              );
            })}
          </div>
          {fieldErrors.permissions?.[0] && <p className="field__error">{fieldErrors.permissions[0]}</p>}
        </div>
      </form>
    </Modal>
  );
}
