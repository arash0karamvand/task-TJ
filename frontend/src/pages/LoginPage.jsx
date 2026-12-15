import { Navigate } from 'react-router-dom';
import { BarChart3, CalendarDays, Landmark, ShieldCheck, Users } from 'lucide-react';

import { useAuth } from '@/features/auth/AuthContext';
import LoginForm from '@/features/auth/LoginForm';
import { formatDualDate, todayISO } from '@/shared/lib/date';

const HIGHLIGHTS = [
  { icon: Users, title: 'سلسله‌مراتب سازمانی', text: 'مدیرعامل، مدیران شاخه و دپارتمان‌های تخصصی' },
  { icon: CalendarDays, title: 'تقویم دوگانه', text: 'شمسی و میلادی، با نمای تسک‌های فردا' },
  { icon: BarChart3, title: 'نمای مدیریتی', text: 'تسک‌ها بر اساس اولویت و بر اساس فرد' },
  { icon: ShieldCheck, title: 'دسترسی نقش‌محور', text: 'هر نقش فقط همان چیزی را می‌بیند که باید' },
];

export default function LoginPage() {
  const { user, isLoading } = useAuth();

  if (!isLoading && user) return <Navigate to="/" replace />;

  return (
    <div className="auth-page">
      <section className="auth-hero">
        <div className="auth-hero__top">
          <div className="auth-brand">
            <span className="brand-mark">
              <Landmark size={23} strokeWidth={1.7} />
            </span>
            <div className="brand-text">
              <strong>تخت جمشید</strong>
              <span>سامانهٔ مدیریت تسک</span>
            </div>
          </div>
          <span className="auth-hero__date">{formatDualDate(todayISO())}</span>
        </div>

        <div className="auth-hero__content">
          <span className="auth-hero__eyebrow">نظم سازمانی، در یک نگاه</span>
          <h1>
            کارها را بسپارید،
            <br />
            پیشرفت را ببینید.
          </h1>
          <p className="auth-hero__lead">
            از ثبت درخواست فروش حضوری تا هماهنگی انبار و حسابداری؛ همهٔ تسک‌های تیم در یک فضای شفاف،
            اولویت‌بندی‌شده و قابل پیگیری.
          </p>

          <div className="auth-highlights">
            {HIGHLIGHTS.map(({ icon: Icon, title, text }) => (
              <div key={title} className="auth-highlight">
                <span className="auth-highlight__icon">
                  <Icon size={18} strokeWidth={1.7} />
                </span>
                <div>
                  <strong>{title}</strong>
                  <p>{text}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="auth-hero__columns" aria-hidden="true">
          <span />
          <span />
          <span />
          <span />
          <span />
        </div>
        <p className="auth-hero__foot">شرکت تخت جمشید · نسخهٔ داخلی سازمانی</p>
      </section>

      <section className="auth-panel">
        <LoginForm />
      </section>
    </div>
  );
}
