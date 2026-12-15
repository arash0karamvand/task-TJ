export const DEPARTMENT_ICONS = {
  management: 'landmark',
  sales: 'handshake',
  warehouse: 'package',
  accounting: 'calculator',
  admin: 'settings',
};

export function departmentLabel(department) {
  return department?.name ?? 'بدون دپارتمان';
}
