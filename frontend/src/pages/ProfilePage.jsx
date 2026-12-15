import { useEffect, useState } from 'react';
import { Building2, CalendarDays, CheckCircle2, KeyRound, Mail, Phone, Save, ShieldCheck, UserRound } from 'lucide-react';

import { useAuth } from '@/features/auth/AuthContext';
import { authApi } from '@/features/auth/api';
import { ROLE_LABELS } from '@/entities/user/model';
import { formatDualDate, formatMoment, todayISO } from '@/shared/lib/date';
import Avatar from '@/shared/ui/Avatar';
import Badge from '@/shared/ui/Badge';
import Button from '@/shared/ui/Button';
import Field from '@/shared/ui/Field';
import Input from '@/shared/ui/Input';
import PageHeader from '@/shared/ui/PageHeader';
import { useToast } from '@/shared/ui/Toast';

const EMPTY_PASSWORDS = {
  current_password: '',
  password: '',
  password_confirmation: '',
};

export default function ProfilePage() {
  const { user, refreshUser } = useAuth();
  const toast = useToast();

  const [contact, setContact] = useState({ name: '', phone: '', job_title: '' });
  const [contactErrors, setContactErrors] = useState({});
  const [contactMessage, setContactMessage] = useState('');
  const [savingContact, setSavingContact] = useState(false);

  const [passwords, setPasswords] = useState(EMPTY_PASSWORDS);
  const [passwordErrors, setPasswordErrors] = useState({});
  const [passwordMessage, setPasswordMessage] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => {
    if (!user) return;
    setContact({
      name: user.name ?? '',
      phone: user.phone ?? '',
      job_title: user.job_title ?? '',
    });
  }, [user?.id]);

  const changeContact = (field) => (event) => {
    setContact((current) => ({ ...current, [field]: event.target.value }));
    setContactErrors((current) => ({ ...current, [field]: undefined }));
  };

  const changePassword = (field) => (event) => {
    setPasswords((current) => ({ ...current, [field]: event.target.value }));
    setPasswordErrors((current) => ({ ...current, [field]: undefined }));
  };

  const submitContact = async (event) => {
    event.preventDefault();
    setContactErrors({});
    setContactMessage('');
    setSavingContact(true);

    try {
      await authApi.updateProfile({
        name: contact.name.trim(),
        phone: contact.phone.trim() || null,
        job_title: contact.job_title.trim() || null,
      });
      await refreshUser();
      toast.success('اطلاعات حساب به‌روزرسانی شد.');
    } catch (requestError) {
      setContactErrors(requestError.errors ?? {});
      setContactMessage(requestError.message || 'ذخیرهٔ اطلاعات انجام نشد.');
    } finally {
      setSavingContact(false);
    }
  };

  const submitPassword = async (event) => {
    event.preventDefault();
    setPasswordErrors({});
    setPasswordMessage('');

    if (passwords.password.length < 8) {
      setPasswordErrors({ password: ['رمز عبور جدید باید حداقل ۸ نویسه باشد.'] });
      return;
    }

    if (passwords.password !== passwords.password_confirmation) {
      setPasswordErrors({ password_confirmation: ['تکرار رمز عبور با رمز جدید یکسان نیست.'] });
      return;
    }

    setSavingPassword(true);

    try {
      await authApi.updateProfile(passwords);
      setPasswords(EMPTY_PASSWORDS);
      toast.success('رمز عبور با موفقیت تغییر کرد.');
    } catch (requestError) {
      setPasswordErrors(requestError.errors ?? {});
      setPasswordMessage(requestError.message || 'تغییر رمز عبور انجام نشد.');
    } finally {
      setSavingPassword(false);
    }
  };

  const counts = user?.counts ?? {};

  return (
    <>
      <PageHeader
        eyebrow="حساب کاربری"
        title="پروفایل من"
        subtitle={`${ROLE_LABELS[user?.role] ?? 'کاربر'}${user?.department?.name ? ` · ${user.department.name}` : ''} · ${formatDualDate(todayISO())}`}
      />

      <div className="profile-grid">
        <aside className="panel profile-identity">
          <div className="profile-identity__cover">
            <span className="profile-identity__pattern" aria-hidden="true" />
            <Avatar name={user?.name} size="xl" className="profile-identity__avatar" />
          </div>

          <div className="profile-identity__body">
            <h2>{user?.name ?? '—'}</h2>
            <p>{user?.job_title || ROLE_LABELS[user?.role] || 'کاربر سازمان'}</p>

            <div className="profile-identity__badges">
              <Badge tone={user?.role === 'owner' ? 'gold' : user?.role === 'supervisor' ? 'blue' : 'gray'}>
                {ROLE_LABELS[user?.role] ?? 'کاربر'}
              </Badge>
              <Badge tone={user?.is_active ? 'green' : 'danger'} dot>
                {user?.is_active ? 'فعال' : 'غیرفعال'}
              </Badge>
            </div>

            <ul className="profile-facts">
              <li>
                <Mail size={15} />
                <span dir="ltr">{user?.email ?? '—'}</span>
              </li>
              <li>
                <Phone size={15} />
                <span dir="ltr">{user?.phone || 'شماره‌ای ثبت نشده'}</span>
              </li>
              <li>
                <Building2 size={15} />
                {user?.department?.name ?? 'بدون دپارتمان'}
              </li>
              <li>
                <CalendarDays size={15} />
                عضو از {user?.created_at ? formatMoment(user.created_at) : '—'}
              </li>
            </ul>

            <div className="profile-counts">
              <div>
                <small>باز</small>
                <strong className="u-num">{counts.open ?? 0}</strong>
              </div>
              <div>
                <small>عقب‌افتاده</small>
                <strong className="u-num">{counts.overdue ?? 0}</strong>
              </div>
              <div>
                <small>انجام‌شده</small>
                <strong className="u-num">{counts.done ?? 0}</strong>
              </div>
            </div>
          </div>
        </aside>

        <div className="profile-forms">
          <section className="panel profile-card">
            <header className="profile-card__head">
              <span className="profile-card__icon">
                <UserRound size={18} />
              </span>
              <div>
                <h2>اطلاعات تماس</h2>
                <p>نام نمایشی، شمارهٔ تماس و عنوان شغلی خود را به‌روزرسانی کنید.</p>
              </div>
            </header>

            <form className="form-grid" onSubmit={submitContact}>
              {contactMessage && (
                <div className="alert alert--error form-grid__full" role="alert">
                  {contactMessage}
                </div>
              )}

              <Field label="نام و نام خانوادگی" htmlFor="profile-name" required error={contactErrors.name?.[0]}>
                <Input
                  id="profile-name"
                  icon={UserRound}
                  value={contact.name}
                  onChange={changeContact('name')}
                  maxLength={120}
                  required
                />
              </Field>

              <Field label="شمارهٔ تماس" htmlFor="profile-phone" error={contactErrors.phone?.[0]}>
                <Input
                  id="profile-phone"
                  icon={Phone}
                  type="tel"
                  dir="ltr"
                  value={contact.phone}
                  onChange={changeContact('phone')}
                  placeholder="0912…"
                  maxLength={30}
                />
              </Field>

              <Field
                label="عنوان شغلی"
                htmlFor="profile-job"
                hint="نقش‌ها و دپارتمان فقط توسط مدیرعامل تغییر می‌کنند."
                error={contactErrors.job_title?.[0]}
                className="form-grid__full"
              >
                <Input
                  id="profile-job"
                  icon={ShieldCheck}
                  value={contact.job_title}
                  onChange={changeContact('job_title')}
                  placeholder="مثلاً کارشناس فروش حضوری"
                  maxLength={120}
                />
              </Field>

              <div className="profile-card__actions form-grid__full">
                <Button type="submit" icon={Save} loading={savingContact}>
                  ذخیرهٔ اطلاعات
                </Button>
              </div>
            </form>
          </section>

          <section className="panel profile-card">
            <header className="profile-card__head">
              <span className="profile-card__icon profile-card__icon--gold">
                <KeyRound size={18} />
              </span>
              <div>
                <h2>تغییر رمز عبور</h2>
                <p>برای امنیت بیشتر، از رمز فعلی خود استفاده کنید و رمز تازهٔ قوی انتخاب کنید.</p>
              </div>
            </header>

            <form className="form-grid" onSubmit={submitPassword}>
              {passwordMessage && (
                <div className="alert alert--error form-grid__full" role="alert">
                  {passwordMessage}
                </div>
              )}

              <Field label="رمز عبور فعلی" htmlFor="profile-current" required error={passwordErrors.current_password?.[0]} className="form-grid__full">
                <Input
                  id="profile-current"
                  icon={KeyRound}
                  type="password"
                  dir="ltr"
                  autoComplete="current-password"
                  value={passwords.current_password}
                  onChange={changePassword('current_password')}
                  required
                />
              </Field>

              <Field label="رمز عبور جدید" htmlFor="profile-password" required hint="حداقل ۸ نویسه" error={passwordErrors.password?.[0]}>
                <Input
                  id="profile-password"
                  icon={KeyRound}
                  type="password"
                  dir="ltr"
                  autoComplete="new-password"
                  value={passwords.password}
                  onChange={changePassword('password')}
                  minLength={8}
                  required
                />
              </Field>

              <Field label="تکرار رمز جدید" htmlFor="profile-password-confirm" required error={passwordErrors.password_confirmation?.[0]}>
                <Input
                  id="profile-password-confirm"
                  icon={CheckCircle2}
                  type="password"
                  dir="ltr"
                  autoComplete="new-password"
                  value={passwords.password_confirmation}
                  onChange={changePassword('password_confirmation')}
                  minLength={8}
                  required
                />
              </Field>

              <div className="profile-card__actions form-grid__full">
                <Button type="submit" variant="secondary" icon={ShieldCheck} loading={savingPassword}>
                  به‌روزرسانی رمز عبور
                </Button>
              </div>
            </form>
          </section>
        </div>
      </div>
    </>
  );
}
