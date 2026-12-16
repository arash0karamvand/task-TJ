export const ALL_SECTIONS = ['dashboard', 'tasks', 'calendar', 'daily_tasks', 'people', 'org', 'reports', 'tickets', 'users'];

export function sectionsOf(user) {
  if (!user) return [];
  if (Array.isArray(user.sections)) return user.sections;
  return user.role === 'owner' ? ALL_SECTIONS : [];
}

export function canSeeSection(user, section) {
  if (!user) return false;
  if (section === 'profile') return true;
  if (user.role === 'owner') return true;
  return sectionsOf(user).includes(section);
}

// Ordered destinations used to pick the landing page / mobile quick tabs
export const SECTION_ROUTES = [
  { section: 'dashboard', path: '/' },
  { section: 'tasks', path: '/tasks' },
  { section: 'calendar', path: '/calendar' },
  { section: 'daily_tasks', path: '/daily-tasks' },
  { section: 'reports', path: '/reports' },
  { section: 'people', path: '/people' },
  { section: 'org', path: '/org' },
  { section: 'tickets', path: '/tickets' },
  { section: 'users', path: '/users' },
];

export function landingPath(user) {
  const route = SECTION_ROUTES.find((item) => canSeeSection(user, item.section));
  return route?.path ?? '/profile';
}
