import { useEffect, useMemo, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  CalendarDays,
  CalendarRange,
  ClipboardList,
  FileText,
  Landmark,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  Network,
  Ticket,
  UserCog,
  UserRound,
  Users,
  X,
} from 'lucide-react';

import { useAuth } from '@/features/auth/AuthContext';
import { usePermissions } from '@/features/auth/usePermissions';
import NotificationsBell from '@/features/notifications/NotificationsBell';
import { formatGregorian, formatJalali, todayISO } from '@/shared/lib/date';
import { landingPath } from '@/shared/lib/access';
import Avatar from '@/shared/ui/Avatar';
import Button from '@/shared/ui/Button';

const NAV_GROUPS = [
  {
    label: 'فضای کاری',
    items: [
      { to: '/', label: 'داشبورد', shortLabel: 'داشبورد', icon: LayoutDashboard, end: true, section: 'dashboard', subtitle: 'نمای کلی کارها و اولویت‌ها' },
      { to: '/tasks', label: 'تسک‌ها', shortLabel: 'تسک‌ها', icon: ListChecks, section: 'tasks', subtitle: 'مدیریت و پیگیری تسک‌های سازمان' },
      { to: '/calendar', label: 'تقویم', shortLabel: 'تقویم', icon: CalendarDays, section: 'calendar', subtitle: 'نمای ماهانهٔ شمسی و میلادی' },
      { to: '/daily-tasks', label: 'کارهای روزانه', shortLabel: 'روزانه', icon: ClipboardList, section: 'daily_tasks', subtitle: 'جدول کارهای تکرارشونده و روزانه' },
      { to: '/reports', label: 'گزارش‌ها', shortLabel: 'گزارش‌ها', icon: FileText, section: 'reports', subtitle: 'ارسال گزارش و خلاصهٔ مدیران' },
    ],
  },
  {
    label: 'سازمان',
    items: [
      { to: '/people', label: 'افراد', shortLabel: 'افراد', icon: Users, managerOnly: true, section: 'people', subtitle: 'تسک‌های هر عضو و آرشیو کارها' },
      { to: '/org', label: 'سازمان', shortLabel: 'سازمان', icon: Network, section: 'org', subtitle: 'سلسله‌مراتب و چارت سازمانی' },
      { to: '/tickets', label: 'تیکت‌ها', shortLabel: 'تیکت‌ها', icon: Ticket, section: 'tickets', subtitle: 'تیکت به بخش‌ها و همکاران' },
      { to: '/users', label: 'مدیریت کاربران', shortLabel: 'کاربران', icon: UserCog, ownerOnly: true, section: 'users', subtitle: 'کاربران، نقش‌ها و دپارتمان‌ها' },
    ],
  },
  {
    label: 'حساب من',
    items: [{ to: '/profile', label: 'پروفایل', shortLabel: 'پروفایل', icon: UserRound, section: 'profile', subtitle: 'اطلاعات حساب کاربری' }],
  },
];

const QUICK_ORDER = ['/', '/tasks', '/calendar', '/daily-tasks', '/reports', '/people', '/org', '/tickets'];

const matchesPath = (item, pathname) =>
  item.end ? pathname === item.to : pathname === item.to || pathname.startsWith(`${item.to}/`);

export default function AppShell() {
  const { user, logout } = useAuth();
  const { canSee, isOwner } = usePermissions();
  const navigate = useNavigate();
  const location = useLocation();
  const [navOpen, setNavOpen] = useState(false); // desktop hamburger drawer
  const [sheetOpen, setSheetOpen] = useState(false); // mobile "more" bottom sheet

  useEffect(() => {
    setNavOpen(false);
    setSheetOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const anyOpen = navOpen || sheetOpen;
    if (!anyOpen) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [navOpen, sheetOpen]);

  useEffect(() => {
    if (!navOpen && !sheetOpen) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        setNavOpen(false);
        setSheetOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [navOpen, sheetOpen]);

  const visibleGroups = useMemo(
    () =>
      NAV_GROUPS.map((group) => ({
        ...group,
        items: group.items.filter((item) => {
          if (item.ownerOnly && !isOwner) return false;
          if (item.managerOnly && !['owner', 'supervisor'].includes(user?.role)) return false;
          if (item.section && item.section !== 'profile' && !canSee(item.section)) return false;
          return true;
        }),
      })).filter((group) => group.items.length > 0),
    [user?.role, isOwner, canSee],
  );

  const allItems = useMemo(() => visibleGroups.flatMap((group) => group.items), [visibleGroups]);

  const activeItem = useMemo(
    () =>
      allItems
        .filter((item) => matchesPath(item, location.pathname))
        .sort((a, b) => b.to.length - a.to.length)[0] ?? allItems[0],
    [allItems, location.pathname],
  );

  // Primary destinations shown in the mobile bottom navigation bar.
  const quickItems = useMemo(() => {
    const ordered = QUICK_ORDER.map((path) => allItems.find((item) => item.to === path)).filter(Boolean);
    if (ordered.length > 0) return ordered.slice(0, 4);
    const fallback = landingPath(user);
    return allItems.filter((item) => item.to === fallback).slice(0, 1);
  }, [allItems, user]);

  const isMoreActive = !quickItems.some((item) => matchesPath(item, location.pathname));

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const today = todayISO();

  return (
    <div className={`shell ${navOpen ? 'is-nav-open' : ''}`}>
      <div className="sidebar-scrim" onClick={() => setNavOpen(false)} aria-hidden="true" />

      <aside className="sidebar" aria-label="منوی کناری">
        <div className="sidebar__brand">
          <span className="brand-mark">
            <Landmark size={23} strokeWidth={1.7} />
          </span>
          <div className="brand-text">
            <strong>تخت جمشید</strong>
            <span>مدیریت تسک سازمانی</span>
          </div>
          <button
            type="button"
            className="icon-btn sidebar__close"
            onClick={() => setNavOpen(false)}
            aria-label="بستن منو"
          >
            <X size={19} />
          </button>
        </div>

        <nav className="nav" aria-label="منوی اصلی">
          {visibleGroups.map((group) => (
            <div key={group.label}>
              <p className="nav__label">{group.label}</p>
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    className={({ isActive }) => `nav__link ${isActive ? 'is-active' : ''}`}
                  >
                    <span className="nav__icon">
                      <Icon size={18} strokeWidth={1.8} />
                    </span>
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="sidebar__foot">
          <div className="sidebar-user">
            <Avatar name={user?.name} size="sm" />
            <div className="sidebar-user__meta">
              <p className="sidebar-user__name u-truncate">{user?.name}</p>
              <p className="sidebar-user__role u-truncate">{user?.job_title || activeItem?.label || ''}</p>
            </div>
            <button type="button" className="sidebar-user__logout" onClick={handleLogout} title="خروج از حساب" aria-label="خروج از حساب">
              <LogOut size={17} />
            </button>
          </div>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <button
            type="button"
            className="icon-btn topbar__menu"
            onClick={() => setNavOpen(true)}
            aria-label="باز کردن منوی همبرگری"
            aria-expanded={navOpen}
          >
            <Menu size={21} />
          </button>

          <div className="topbar__title">
            <h1>{activeItem?.label ?? 'داشبورد'}</h1>
            <p>{activeItem?.subtitle}</p>
          </div>

          <div className="topbar__spacer" />

          <NotificationsBell />

          <div className="date-chip" title="تاریخ شمسی و میلادی">
            <CalendarRange size={15} />
            <span className="date-chip__jalali">{formatJalali(today)}</span>
            <span className="date-chip__dot" aria-hidden="true" />
            <span className="date-chip__gregorian">{formatGregorian(today)}</span>
          </div>
        </header>

        <main className="page">
          <Outlet />
        </main>
      </div>

      <nav className="bottom-nav" aria-label="ناوبری سریع">
        {quickItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => `bottom-nav__item ${isActive ? 'is-active' : ''}`}
            >
              <span className="bottom-nav__icon">
                <Icon size={20} strokeWidth={1.9} />
              </span>
              <span>{item.shortLabel || item.label}</span>
            </NavLink>
          );
        })}
        <button
          type="button"
          className={`bottom-nav__item ${isMoreActive || sheetOpen ? 'is-active' : ''}`}
          onClick={() => setSheetOpen(true)}
          aria-expanded={sheetOpen}
          aria-label="بیشتر — باز شدن منو از پایین"
        >
          <span className="bottom-nav__icon">
            <Menu size={20} strokeWidth={1.9} />
          </span>
          <span>بیشتر</span>
        </button>
      </nav>

      {/* Mobile / tablet "More" bottom sheet — slides up from the bottom */}
      <div
        className={`sheet-scrim ${sheetOpen ? 'is-open' : ''}`}
        onClick={() => setSheetOpen(false)}
        aria-hidden="true"
      />
      <section
        className={`mobile-sheet ${sheetOpen ? 'is-open' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label="منوی بیشتر"
        aria-hidden={!sheetOpen}
      >
        <span className="mobile-sheet__handle" aria-hidden="true" />

        <header className="mobile-sheet__head">
          <div className="u-grow">
            <strong>منوی بیشتر</strong>
            <small>
              {user?.name}
              {user?.job_title ? ` · ${user.job_title}` : ''}
            </small>
          </div>
          <button type="button" className="icon-btn" onClick={() => setSheetOpen(false)} aria-label="بستن منو">
            <X size={19} />
          </button>
        </header>

        <nav className="mobile-sheet__nav" aria-label="منوی کامل">
          {visibleGroups.map((group) => (
            <div key={group.label} className="mobile-sheet__group">
              <p className="mobile-sheet__label">{group.label}</p>
              <div className="mobile-sheet__grid">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.end}
                      onClick={() => setSheetOpen(false)}
                      className={({ isActive }) => `sheet-link ${isActive ? 'is-active' : ''}`}
                    >
                      <span className="sheet-link__icon">
                        <Icon size={18} strokeWidth={1.8} />
                      </span>
                      <span>{item.label}</span>
                    </NavLink>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <footer className="mobile-sheet__foot">
          <Button variant="secondary" icon={LogOut} onClick={handleLogout}>
            خروج از حساب
          </Button>
        </footer>
      </section>
    </div>
  );
}
