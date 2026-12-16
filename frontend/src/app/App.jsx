import { Suspense, lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';

import AppShell from '@/app/layouts/AppShell';
import RequireAuth, { RequireRole, RequireSection } from '@/app/guards';
import FullPageLoader from '@/shared/ui/FullPageLoader';
const LoginPage = lazy(() => import('@/pages/LoginPage'));
const DashboardPage = lazy(() => import('@/pages/DashboardPage'));
const TasksPage = lazy(() => import('@/pages/TasksPage'));
const CalendarPage = lazy(() => import('@/pages/CalendarPage'));
const ReportsPage = lazy(() => import('@/pages/ReportsPage'));
const PeoplePage = lazy(() => import('@/pages/PeoplePage'));
const OrgPage = lazy(() => import('@/pages/OrgPage'));
const TicketsPage = lazy(() => import('@/pages/TicketsPage'));
const DailyTasksPage = lazy(() => import('@/pages/DailyTasksPage'));
const UsersPage = lazy(() => import('@/pages/UsersPage'));
const ProfilePage = lazy(() => import('@/pages/ProfilePage'));

export default function App() {
  return (
    <Suspense fallback={<FullPageLoader />}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />

        <Route
          element={
            <RequireAuth>
              <AppShell />
            </RequireAuth>
          }
        >
          <Route
            index
            element={
              <RequireSection section="dashboard">
                <DashboardPage />
              </RequireSection>
            }
          />
          <Route
            path="tasks"
            element={
              <RequireSection section="tasks">
                <TasksPage />
              </RequireSection>
            }
          />
          <Route
            path="calendar"
            element={
              <RequireSection section="calendar">
                <CalendarPage />
              </RequireSection>
            }
          />
          <Route
            path="reports"
            element={
              <RequireSection section="reports">
                <ReportsPage />
              </RequireSection>
            }
          />
          <Route
            path="tickets"
            element={
              <RequireSection section="tickets">
                <TicketsPage />
              </RequireSection>
            }
          />
          <Route
            path="daily-tasks"
            element={
              <RequireSection section="daily_tasks">
                <DailyTasksPage />
              </RequireSection>
            }
          />
          <Route
            path="people"
            element={
              <RequireSection section="people">
                <RequireRole roles={['owner', 'supervisor']}>
                  <PeoplePage />
                </RequireRole>
              </RequireSection>
            }
          />
          <Route
            path="org"
            element={
              <RequireSection section="org">
                <OrgPage />
              </RequireSection>
            }
          />
          <Route path="profile" element={<ProfilePage />} />
          <Route
            path="users"
            element={
              <RequireSection section="users">
                <RequireRole roles={['owner']}>
                  <UsersPage />
                </RequireRole>
              </RequireSection>
            }
          />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
