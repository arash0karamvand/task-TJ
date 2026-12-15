export const ROLE_LABELS = {
  owner: 'مدیرعامل',
  supervisor: 'مدیر',
  employee: 'کارمند',
};

export const ROLE_OPTIONS = [
  { value: 'employee', label: 'کارمند' },
  { value: 'supervisor', label: 'مدیر' },
  { value: 'owner', label: 'مدیرعامل' },
];

export const SECTION_OPTIONS = [
  { value: 'dashboard', label: 'داشبورد', hint: 'نمای کلی و آمار' },
  { value: 'tasks', label: 'تسک‌ها', hint: 'فهرست، ساخت و پیگیری تسک' },
  { value: 'calendar', label: 'تقویم', hint: 'تقویم شمسی و میلادی' },
  { value: 'people', label: 'افراد', hint: 'پروندهٔ اعضای تیم' },
  { value: 'org', label: 'سازمان', hint: 'چارت سازمانی' },
  { value: 'reports', label: 'گزارش‌ها', hint: 'ارسال گزارش و خلاصهٔ مدیران' },
  { value: 'tickets', label: 'تیکت‌ها', hint: 'تیکت حسابدار به مدیران' },
  { value: 'users', label: 'مدیریت کاربران', hint: 'مخصوص مدیرعامل' },
];

// Sections that can be toggled for non-owner users in the user form
export const ASSIGNABLE_SECTIONS = SECTION_OPTIONS.filter((section) => section.value !== 'users');

export const DEFAULT_SECTIONS = {
  supervisor: ['dashboard', 'tasks', 'calendar', 'people', 'org', 'reports', 'tickets'],
  employee: ['dashboard', 'tasks', 'calendar', 'org', 'reports'],
};

export function roleLabel(role) {
  return ROLE_LABELS[role] ?? 'کاربر';
}

export function initials(name = '') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '؟';
  if (parts.length === 1) return parts[0].slice(0, 2);
  return `${parts[0][0]}${parts[1][0]}`;
}

const AVATAR_GRADIENTS = [
  'linear-gradient(135deg, #3f6a92, #1b3a5c)',
  'linear-gradient(135deg, #b07b2b, #7d5513)',
  'linear-gradient(135deg, #3d7d62, #205844)',
  'linear-gradient(135deg, #8a5570, #5d3249)',
  'linear-gradient(135deg, #5c6e8a, #354257)',
  'linear-gradient(135deg, #a35c4a, #763529)',
  'linear-gradient(135deg, #6a628f, #433d66)',
];

export function avatarGradient(name = '') {
  let hash = 0;
  const text = String(name);
  for (let index = 0; index < text.length; index += 1) {
    hash = (hash * 31 + text.charCodeAt(index)) % 997;
  }
  return AVATAR_GRADIENTS[hash % AVATAR_GRADIENTS.length];
}

export function fullName(user) {
  return user?.name || 'کاربر';
}
