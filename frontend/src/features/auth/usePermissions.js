import { useAuth } from './AuthContext';
import { canSeeSection, sectionsOf } from '@/shared/lib/access';

/**
 * نسخهٔ آینه‌ای قواعد Policyها در بک‌اند.
 * این فقط برای UX است؛ امنیت واقعی در سرور اعمال می‌شود.
 */
export function usePermissions() {
  const { user } = useAuth();
  const role = user?.role;
  const isOwner = role === 'owner';
  const isSupervisor = role === 'supervisor';
  const isManager = isOwner || isSupervisor;
  const isAccountant = Boolean(user?.can_create_tickets);
  const sections = sectionsOf(user);

  const canSee = (section) => canSeeSection(user, section);

  const can = (ability) => {
    switch (ability) {
      case 'task.create':
        return Boolean(user);
      case 'task.createForOthers':
      case 'task.setVisibility':
      case 'task.assignToOthers':
        return isManager;
      case 'people.view':
        return isManager && canSee('people');
      case 'users.manage':
      case 'departments.manage':
        return isOwner;
      case 'org.view':
        return canSee('org');
      case 'reports.view':
        return canSee('reports');
      case 'tickets.view':
        return canSee('tickets');
      case 'tickets.create':
        return isAccountant && canSee('tickets');
      default:
        return false;
    }
  };

  const canAssignTo = (targetUser) => {
    if (!user || !targetUser) return false;
    if (isOwner) return true;
    if (isSupervisor) {
      if (targetUser.role === 'owner') return false;
      return (
        Number(targetUser.manager_id) === Number(user.id) ||
        (targetUser.department_id && targetUser.department_id === user.department_id)
      );
    }
    return Number(targetUser.id) === Number(user.id);
  };

  const canDelegateTo = (targetUser) => {
    if (!user || !targetUser || targetUser.is_active === false) return false;
    if (Number(targetUser.id) === Number(user.id)) return false;
    if (isOwner) return true;
    if (targetUser.role === 'owner') return false;
    if (isSupervisor) {
      return (
        Number(targetUser.manager_id) === Number(user.id) ||
        (targetUser.department_id && targetUser.department_id === user.department_id)
      );
    }
    return true;
  };

  return { user, role, isOwner, isSupervisor, isManager, isAccountant, sections, canSee, can, canAssignTo, canDelegateTo };
}
