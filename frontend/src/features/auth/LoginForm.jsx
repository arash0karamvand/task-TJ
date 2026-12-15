import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, Eye, EyeOff, Lock, Mail } from 'lucide-react';

import Avatar from '@/shared/ui/Avatar';
import Button from '@/shared/ui/Button';
import Field from '@/shared/ui/Field';
import Input from '@/shared/ui/Input';
import { useAuth } from './AuthContext';

// Demo accounts are only bundled/served in development mode; production builds never include them.
const DEMO_ACCOUNTS = import.meta.env.DEV
  ? [
      { email: 'owner@takhtjamshid.ir', name: 'رضا تخت‌جمشیدی', role: 'مدیرعامل' },
      { email: 'supervisor@takhtjamshid.ir', name: 'سارا محمدی', role: 'مدیر فروش حضوری' },
      { email: 'sales@takhtjamshid.ir', name: 'مهدی رضایی', role: 'کارشناس فروش حضوری' },
      { email: 'admin@takhtjamshid.ir', name: 'امیر قاسمی', role: 'ادمین آنلاین' },
      { email: 'crm@takhtjamshid.ir', name: 'نگار کریمی', role: 'کارشناس CRM' },
      { email: 'warehouse@takhtjamshid.ir', name: 'حسین کاظمی', role: 'انباردار' },
      { email: 'accounting@takhtjamshid.ir', name: 'نیلوفر احمدی', role: 'حسابدار' },
    ]
  : [];

export default function LoginForm() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      await login({ email, password, device_name: 'web' });
      navigate(location.state?.from || '/', { replace: true });
    } catch (requestError) {
      setError(
        requestError.status === 401
          ? 'ایمیل یا رمز عبور نادرست است.'
          : requestError.message || 'ورود انجام نشد؛ دوباره تلاش کنید.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (account) => {
    setEmail(account.email);
    setPassword('password');
    setError('');
  };

  return (
    <div className="login-card">
      <div className="login-card__head">
        <h2>ورود به سامانه</h2>
        <p>با حساب سازمانی خود وارد شوید.</p>
      </div>

      <form className="login-form" onSubmit={submit}>
        {error && (
          <div className="alert alert--error" role="alert">
            <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
            <span>{error}</span>
          </div>
        )}

        <Field label="ایمیل سازمانی" htmlFor="email" required>
          <Input
            id="email"
            icon={Mail}
            type="email"
            dir="ltr"
            placeholder="name@takhtjamshid.ir"
            autoComplete="username"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </Field>

        <Field label="رمز عبور" htmlFor="password" required>
          <div className="password-wrap">
            <Input
              id="password"
              icon={Lock}
              type={showPassword ? 'text' : 'password'}
              dir="ltr"
              placeholder="••••••••"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
            <button
              type="button"
              className="password-toggle"
              onClick={() => setShowPassword((value) => !value)}
              aria-label={showPassword ? 'پنهان‌کردن رمز' : 'نمایش رمز'}
            >
              {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </Field>

        <Button type="submit" block loading={submitting}>
          {submitting ? 'در حال ورود…' : 'ورود'}
        </Button>
      </form>

      {import.meta.env.DEV && DEMO_ACCOUNTS.length > 0 && (
        <div className="demo-accounts">
          <div className="demo-accounts__head">
            <span>حساب‌های نمایشی</span>
            <span className="u-dim">رمز همه: password</span>
          </div>
          <div className="demo-accounts__list">
            {DEMO_ACCOUNTS.map((account) => (
              <button key={account.email} type="button" className="demo-account" onClick={() => fillDemo(account)}>
                <Avatar name={account.name} size="sm" />
                <span className="demo-account__meta">
                  <strong>{account.name}</strong>
                  <small>{account.role}</small>
                </span>
                <span className="demo-account__email" dir="ltr">
                  {account.email.split('@')[0]}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
