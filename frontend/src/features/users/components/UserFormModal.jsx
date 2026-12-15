import { useEffect, useMemo, useState } from 'react';
import { Building2, KeyRound, Mail, Phone, ShieldCheck, UserRound } from 'lucide-react';

import { ASSIGNABLE_SECTIONS, ROLE_OPTIONS } from '@/entities/user/model';
import { useToast } from '@/shared/ui/Toast';
import Badge from '@/shared/ui/Badge';
import Button from '@/shared/ui/Button';
import Field from '@/shared/ui/Field';
import Input from '@/shared/ui/Input';
import Modal from '@/shared/ui/Modal';
import Select from '@/shared/ui/Select';
import { useCreateUser, useUpdateUser } from '../queries';

const ASSIGNABLE_LEGACY_ROLES = ROLE_OPTIONS.filter((option) => option.value !== 'owner');

function initialState(user, ownerId, roles) {
  const isOwner = user?.role === 'owner';
  const defaultEmployeeRole = roles.find((role) => role.slug === 'employee') ?? roles[0];
  const roleIds = isOwner
    ? (roles.filter((role) => role.slug === 'owner').map((role) => role.id))
    : user?.roles?.length
      ? user.roles.map((role) => role.id)
      : defaultEmployeeRole
        ? [defaultEmployeeRole.id]
        : [];

  const hasCustomSections = Array.isArray(user?.section_access);
  const selectedRoles = roles.filter((role) => roleIds.includes(role.id));
  const isManagerRole = isOwner || selectedRoles.some((role) => role.is_manager);

  return {
    name: user?.name ?? '',
    email: user?.email ?? '',
    role: user?.role === 'owner' ? 'employee' : user?.role === 'supervisor' ? 'supervisor' : 'employee',
    role_ids: roleIds,
    department_id: user?.department_id ? String(user.department_id) : '',
    manager_id: isOwner
      ? ''
      : isManagerRole && ownerId
        ? String(ownerId)
        : user?.manager_id
          ? String(user.manager_id)
          : ownerId
            ? String(ownerId)
            : '',
    job_title: user?.job_title ?? '',
    phone: user?.phone ?? '',
    password: '',
    is_active: user?.is_active ?? true,
    access_mode: hasCustomSections ? 'custom' : 'roles',
    custom_sections: hasCustomSections
      ? user.section_access.filter((section) => section !== 'users' && section !== 'people')
      : [],
    can_report_direct: Boolean(user?.can_report_direct),
  };
}

export default function UserFormModal({ open, onClose, user = null, departments = [], users = [], roles = [], onSaved }) {
  const toast = useToast();
  const createUser = useCreateUser();
  const updateUser = useUpdateUser();

  const owner = useMemo(() => users.find((candidate) => candidate.role === 'owner'), [users]);
  const ownerId = owner?.id;
  const isEditingOwner = user?.role === 'owner';

  const [form, setForm] = useState(() => initialState(user, ownerId, roles));
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});

  const saving = createUser.isPending || updateUser.isPending;

  useEffect(() => {
    if (!open) return;
    setForm(initialState(user, ownerId, roles));
    setError('');
    setFieldErrors({});
  }, [open, user?.id, ownerId, roles.length]);

  const managers = useMemo(
    () =>
      users.filter(
        (candidate) =>
          candidate.is_active !== false &&
          ['owner', 'supervisor'].includes(candidate.role) &&
          Number(candidate.id) !== Number(user?.id),
      ),
    [users, user?.id],
  );

  const selectableRoles = useMemo(
    () => roles.filter((role) => !role.is_owner_role || isEditingOwner),
    [roles, isEditingOwner],
  );

  const selectedRoles = useMemo(
    () => roles.filter((role) => form.role_ids.includes(role.id)),
    [roles, form.role_ids],
  );

  const hasManagerRole = selectedRoles.some((role) => role.is_manager);

  const inheritedSections = useMemo(() => {
    const union = new Set();
    selectedRoles.forEach((role) => (role.permissions ?? []).forEach((item) => union.add(item)));
    union.delete('users');
    if (!hasManagerRole) union.delete('people');
    return ASSIGNABLE_SECTIONS.map((section) => section.value).filter((value) => union.has(value));
  }, [selectedRoles, hasManagerRole]);

  const change = (field) => (event) => {
    const value = event?.target?.type === 'checkbox' ? event.target.checked : event.target.value;
    setForm((current) => ({ ...current, [field]: value }));
    setFieldErrors((current) => ({ ...current, [field]: undefined }));
  };

  const toggleRole = (roleId) => {
    setForm((current) => {
      const exists = current.role_ids.includes(roleId);
      const nextIds = exists ? current.role_ids.filter((id) => id !== roleId) : [...current.role_ids, roleId];
      const nextRoles = roles.filter((role) => nextIds.includes(role.id));
      const managerRole = nextRoles.some((role) => role.is_manager);

      return {
        ...current,
        role_ids: nextIds,
        manager_id: managerRole && ownerId ? String(ownerId) : current.manager_id || (ownerId ? String(ownerId) : ''),
      };
    });
    setFieldErrors((current) => ({ ...current, role_ids: undefined }));
  };

  const toggleCustomSection = (section) => {
    setForm((current) => ({
      ...current,
      custom_sections: current.custom_sections.includes(section)
        ? current.custom_sections.filter((item) => item !== section)
        : [...current.custom_sections, section],
    }));
  };

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setFieldErrors({});

    if (!isEditingOwner && form.role_ids.length === 0) {
      setFieldErrors({ role_ids: ['حداقل یک نقش برای کاربر انتخاب کنید.'] });
      return;
    }

    if (!user && form.password.trim().length < 8) {
      setFieldErrors({ password: ['رمز عبور باید حداقل ۸ نویسه باشد.'] });
      return;
    }

    const payload = {
      name: form.name.trim(),
      email: form.email.trim(),
      department_id: form.department_id ? Number(form.department_id) : null,
      job_title: form.job_title.trim() || null,
      phone: form.phone.trim() || null,
      is_active: Boolean(form.is_active),
    };

    if (!isEditingOwner) {
      payload.role_ids = form.role_ids;
      payload.manager_id = hasManagerRole ? ownerId ?? null : form.manager_id ? Number(form.manager_id) : ownerId ?? null;
      payload.section_access = form.access_mode === 'custom' ? form.custom_sections : null;
      payload.can_report_direct = Boolean(form.can_report_direct);
    }

    if (form.password.trim()) payload.password = form.password;

    try {
      const response = user
        ? await updateUser.mutateAsync({ id: user.id, payload })
        : await createUser.mutateAsync(payload);

      toast.success(user ? 'اطلاعات کاربر به‌روزرسانی شد.' : 'حساب کاربری جدید ساخته شد.');
      onSaved?.(response.data);
      onClose?.();
    } catch (requestError) {
      setError(requestError.message || 'ذخیرهٔ کاربر انجام نشد.');
      setFieldErrors(requestError.errors ?? {});
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={user ? 'ویرایش کاربر' : 'کاربر جدید'}
      subtitle={user ? 'نقش‌ها، مدیر مستقیم، دسترسی‌ها و اطلاعات تماس را اصلاح کنید.' : 'کاربر را ماژولار تعریف کنید: چند نقش، مدیر مستقیم و دسترسی‌های بخش‌ها.'}
      wide
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            انصراف
          </Button>
          <Button type="submit" form="user-form" loading={saving} icon={user ? ShieldCheck : UserRound}>
            {user ? 'ذخیرهٔ تغییرات' : 'ساخت حساب'}
          </Button>
        </>
      }
    >
      <form id="user-form" className="form-grid" onSubmit={submit}>
        {error && (
          <div className="alert alert--error form-grid__full" role="alert">
            {error}
          </div>
        )}

        <Field label="نام و نام خانوادگی" htmlFor="user-name" required error={fieldErrors.name?.[0]}>
          <Input id="user-name" icon={UserRound} value={form.name} onChange={change('name')} maxLength={120} required />
        </Field>

        <Field label="ایمیل سازمانی" htmlFor="user-email" required error={fieldErrors.email?.[0]}>
          <Input
            id="user-email"
            icon={Mail}
            type="email"
            dir="ltr"
            value={form.email}
            onChange={change('email')}
            maxLength={190}
            required
          />
        </Field>

        <Field label="دپارتمان / بخش" htmlFor="user-department" error={fieldErrors.department_id?.[0]}>
          <Select id="user-department" value={form.department_id} onChange={change('department_id')}>
            <option value="">بدون دپارتمان</option>
            {departments.map((department) => (
              <option key={department.id} value={department.id}>
                {department.name}
              </option>
            ))}
          </Select>
        </Field>

        {!isEditingOwner && (
          <Field
            label="مدیر مستقیم"
            htmlFor="user-manager"
            hint={
              hasManagerRole
                ? 'کاربر دارای نقش مدیریتی مستقیماً زیر نظر مدیرعامل است.'
                : 'اگر خالی/بدون مدیر باشد یا مدیر در دسترس نباشد، مدیر او یک درجه بالاتر یعنی مدیرعامل خواهد بود.'
            }
            error={fieldErrors.manager_id?.[0]}
          >
            <Select
              id="user-manager"
              value={hasManagerRole ? String(ownerId ?? '') : form.manager_id}
              onChange={change('manager_id')}
              disabled={hasManagerRole}
            >
              {!form.manager_id && <option value="">مدیرعامل (یک درجه بالاتر)</option>}
              {managers.map((manager) => (
                <option key={manager.id} value={manager.id}>
                  {manager.name} — {manager.job_title || manager.role_label}
                </option>
              ))}
            </Select>
          </Field>
        )}

        <Field label="عنوان شغلی" htmlFor="user-job" error={fieldErrors.job_title?.[0]}>
          <Input
            id="user-job"
            icon={Building2}
            value={form.job_title}
            onChange={change('job_title')}
            placeholder="مثلاً کارشناس فروش حضوری"
            maxLength={120}
          />
        </Field>

        <Field label="شمارهٔ تماس" htmlFor="user-phone" error={fieldErrors.phone?.[0]}>
          <Input
            id="user-phone"
            icon={Phone}
            type="tel"
            dir="ltr"
            value={form.phone}
            onChange={change('phone')}
            placeholder="0912…"
            maxLength={30}
          />
        </Field>

        <Field
          label={user ? 'رمز عبور تازه' : 'رمز عبور'}
          htmlFor="user-password"
          required={!user}
          hint={user ? 'برای تغییر رمز پر کنید؛ در غیر این صورت خالی بگذارید.' : 'حداقل ۸ نویسه'}
          error={fieldErrors.password?.[0]}
        >
          <Input
            id="user-password"
            icon={KeyRound}
            type="password"
            dir="ltr"
            value={form.password}
            onChange={change('password')}
            autoComplete="new-password"
            minLength={8}
            maxLength={100}
            required={!user}
          />
        </Field>

        <label className="switch-row" htmlFor="user-active">
          <span>
            <strong>حساب فعال باشد</strong>
            <small>کاربران غیرفعال نمی‌توانند وارد سامانه شوند.</small>
          </span>
          <input id="user-active" type="checkbox" checked={form.is_active} onChange={change('is_active')} />
          <span className="switch" aria-hidden="true" />
        </label>

        {!isEditingOwner && (
          <div className="form-grid__full section-access">
            <div className="section-access__head">
              <strong>
                نقش‌های کاربر <span className="field__required" aria-hidden="true">*</span>
              </strong>
              <small>می‌توانید چند نقش هم‌زمان بدهید؛ کاربر اجتماع دسترسی‌های همهٔ نقش‌ها را دارد.</small>
            </div>
            <div className="role-picker">
              {selectableRoles.map((role) => {
                const checked = form.role_ids.includes(role.id);
                return (
                  <label key={role.id} className={`role-option ${checked ? 'is-selected' : ''}`}>
                    <input type="checkbox" checked={checked} onChange={() => toggleRole(role.id)} />
                    <span className="u-grow">
                      <strong>{role.name}</strong>
                      <small>{role.description || 'بدون توضیح'}</small>
                    </span>
                    <span className="role-option__badges">
                      {role.is_manager && <Badge tone="blue">مدیریتی</Badge>}
                      {role.can_create_tickets && <Badge tone="amber">تیکت</Badge>}
                    </span>
                  </label>
                );
              })}
            </div>
            {fieldErrors.role_ids?.[0] && <p className="field__error">{fieldErrors.role_ids[0]}</p>}
            {fieldErrors.role?.[0] && <p className="field__error">{fieldErrors.role[0]}</p>}
            {selectedRoles.length > 0 && (
              <p className="role-inherit-preview">
                دسترسی بخش‌ها از نقش‌ها: <strong>{inheritedSections.map((key) => ASSIGNABLE_SECTIONS.find((item) => item.value === key)?.label).filter(Boolean).join('، ') || 'بدون بخش'}</strong>
              </p>
            )}
          </div>
        )}

        {!isEditingOwner && (
          <div className="form-grid__full section-access">
            <div className="section-access__head">
              <strong>دسترسی بخش‌ها</strong>
              <small>
                به‌صورت پیش‌فرض از نقش‌های کاربر گرفته می‌شود. اگر بخواهید می‌توانید دسترسی اختصاصی تعیین کنید (جایگزین دسترسی نقش‌ها). پروفایل همیشه در دسترس است و مدیریت کاربران مخصوص مدیرعامل است.
              </small>
            </div>
            <div className="segmented" role="group" aria-label="نحوهٔ تعیین دسترسی بخش‌ها">
              <button
                type="button"
                className={`segmented__btn ${form.access_mode === 'roles' ? 'is-active' : ''}`}
                onClick={() => setForm((current) => ({ ...current, access_mode: 'roles' }))}
              >
                پیروی از نقش‌ها
              </button>
              <button
                type="button"
                className={`segmented__btn ${form.access_mode === 'custom' ? 'is-active' : ''}`}
                onClick={() =>
                  setForm((current) => ({
                    ...current,
                    access_mode: 'custom',
                    custom_sections: current.custom_sections.length ? current.custom_sections : inheritedSections,
                  }))
                }
              >
                دسترسی اختصاصی
              </button>
            </div>

            {form.access_mode === 'custom' && (
              <div className="section-grid">
                {ASSIGNABLE_SECTIONS.map((section) => {
                  const disabled = section.value === 'people' && !hasManagerRole;
                  const checked = form.custom_sections.includes(section.value) && !disabled;
                  return (
                    <label
                      key={section.value}
                      className={`section-option ${checked ? 'is-selected' : ''} ${disabled ? 'is-disabled' : ''}`}
                      title={disabled ? 'بخش افراد فقط برای نقش‌های مدیریتی قابل فعال‌سازی است.' : undefined}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={disabled}
                        onChange={() => toggleCustomSection(section.value)}
                      />
                      <span>
                        <strong>{section.label}</strong>
                        <small>{section.hint}</small>
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
            {fieldErrors.section_access?.[0] && <p className="field__error">{fieldErrors.section_access[0]}</p>}
          </div>
        )}

        {!isEditingOwner && (
          <label className="switch-row form-grid__full" htmlFor="user-direct-report">
            <span>
              <strong>مجاز به ارسال مستقیم گزارش به مدیرعامل</strong>
              <small>
                گزارش‌های مسیر «فقط مدیرعامل» از مدیر مستقیم مخفی می‌مانند؛ فعال یا لغو شدن این مجوز همراه با نام شما و زمان در لاگ ثبت می‌شود.
              </small>
            </span>
            <input
              id="user-direct-report"
              type="checkbox"
              checked={form.can_report_direct}
              onChange={change('can_report_direct')}
            />
            <span className="switch" aria-hidden="true" />
          </label>
        )}

        {isEditingOwner && (
          <div className="form-note form-grid__full">
            <ShieldCheck size={15} />
            مدیرعامل به همهٔ بخش‌ها دسترسی کامل دارد و نقش، مدیر مستقیم و دسترسی‌های او قابل محدودکردن نیست.
          </div>
        )}
      </form>
    </Modal>
  );
}
