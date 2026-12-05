import React, { useEffect } from 'react';
import { Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { WorkspaceProvider, useWorkspace } from './context/WorkspaceContext';
import { AppShell } from './components/shell/AppShell';
import { ToastContainer } from './components/shell/ToastContainer';
import { DashboardScreen } from './screens/enterprise/DashboardScreen';
import { RequestsScreen } from './screens/enterprise/RequestsScreen';
import { TasksScreen } from './screens/enterprise/TasksScreen';
import { BusinessProjectsScreen } from './screens/enterprise/BusinessProjectsScreen';
import { WorkflowListScreen } from './screens/enterprise/WorkflowListScreen';
import { WorkflowBuilderScreen } from './screens/enterprise/WorkflowBuilderScreen';
import { ExecutionDetailScreen } from './screens/enterprise/ExecutionDetailScreen';
import { ApprovalCenterScreen } from './screens/enterprise/ApprovalCenterScreen';
import { AiCenterScreen } from './screens/enterprise/AiCenterScreen';
import { AuditCenterScreen } from './screens/enterprise/AuditCenterScreen';
import {
  ConnectorsScreen,
  MemoryScreen,
  OrganizationScreen,
} from './screens/enterprise/SystemModulesScreen';
import { CustomerPortalScreen } from './screens/customer/CustomerPortalScreen';
import { PersonalWorkspaceScreen } from './screens/personal/PersonalWorkspaceScreen';
import {
  PersonalApprovalsScreen,
  PersonalAutomationScreen,
  PersonalPrivacyScreen,
  PersonalWorkScreen,
} from './screens/personal/PersonalModulesScreen';
import { LandingApp } from './landing/LandingApp';
import { AuthRoutePage } from './landing/AuthRoutePage';
import { VerifyEmailScreen } from './screens/auth/VerifyEmailScreen';
import { ResetPasswordScreen } from './screens/auth/ResetPasswordScreen';
import { AccountSettingsScreen } from './screens/auth/AccountSettingsScreen';
import type { EnterpriseRoute, JwtScope } from './types/backend';

const PATH_TO_ENTERPRISE_ROUTE: Record<string, EnterpriseRoute> = {
  dashboard: 'dashboard',
  requests: 'requests',
  tasks: 'tasks',
  projects: 'projects',
  workflows: 'workflows',
  builder: 'builder',
  runs: 'run-detail',
  approvals: 'approvals',
  'ai-center': 'ai-center',
  audit: 'audit',
  connectors: 'connectors',
  memory: 'memory',
  organization: 'organization',
};

const WorkspaceRouteSync: React.FC<{
  targetScope: JwtScope;
  children: React.ReactNode;
}> = ({ targetScope, children }) => {
  const { scope, enterpriseRoute, syncFromLocation } = useWorkspace();
  const location = useLocation();
  const params = useParams();

  useEffect(() => {
    const segments = location.pathname.split('/').filter(Boolean);
    const sub = segments[1] ?? 'dashboard';
    const nextEnterpriseRoute =
      targetScope === 'enterprise'
        ? PATH_TO_ENTERPRISE_ROUTE[sub] ?? 'dashboard'
        : enterpriseRoute;
    syncFromLocation(targetScope, nextEnterpriseRoute, params.runId);
  }, [location.pathname, targetScope, params.runId, scope, enterpriseRoute, syncFromLocation]);

  return <AppShell>{children}</AppShell>;
};

const WorkspaceRoutes: React.FC = () => (
  <WorkspaceProvider>
    <Routes>
      {/* Public Landing & Auth */}
      <Route path="/" element={<LandingApp />} />
      <Route path="/login" element={<AuthRoutePage initialMode="login" />} />
      <Route path="/register" element={<AuthRoutePage initialMode="register" />} />
      <Route path="/verify-email" element={<VerifyEmailScreen />} />
      <Route path="/reset-password" element={<ResetPasswordScreen />} />
      <Route
        path="/account-settings"
        element={
          <AppShell>
            <AccountSettingsScreen />
          </AppShell>
        }
      />

      {/* Business (Enterprise) */}
      <Route path="/business" element={<Navigate to="/business/dashboard" replace />} />
      <Route
        path="/business/dashboard"
        element={
          <WorkspaceRouteSync targetScope="enterprise">
            <DashboardScreen />
          </WorkspaceRouteSync>
        }
      />
      <Route
        path="/business/requests"
        element={
          <WorkspaceRouteSync targetScope="enterprise">
            <RequestsScreen />
          </WorkspaceRouteSync>
        }
      />
      <Route
        path="/business/tasks"
        element={
          <WorkspaceRouteSync targetScope="enterprise">
            <TasksScreen />
          </WorkspaceRouteSync>
        }
      />
      <Route
        path="/business/projects"
        element={
          <WorkspaceRouteSync targetScope="enterprise">
            <BusinessProjectsScreen />
          </WorkspaceRouteSync>
        }
      />
      <Route
        path="/business/workflows"
        element={
          <WorkspaceRouteSync targetScope="enterprise">
            <WorkflowListScreen />
          </WorkspaceRouteSync>
        }
      />
      <Route
        path="/business/builder"
        element={
          <WorkspaceRouteSync targetScope="enterprise">
            <WorkflowBuilderScreen />
          </WorkspaceRouteSync>
        }
      />
      <Route
        path="/business/runs"
        element={
          <WorkspaceRouteSync targetScope="enterprise">
            <ExecutionDetailScreen />
          </WorkspaceRouteSync>
        }
      />
      <Route
        path="/business/runs/:runId"
        element={
          <WorkspaceRouteSync targetScope="enterprise">
            <ExecutionDetailScreen />
          </WorkspaceRouteSync>
        }
      />
      <Route
        path="/business/approvals"
        element={
          <WorkspaceRouteSync targetScope="enterprise">
            <ApprovalCenterScreen />
          </WorkspaceRouteSync>
        }
      />
      <Route
        path="/business/ai-center"
        element={
          <WorkspaceRouteSync targetScope="enterprise">
            <AiCenterScreen />
          </WorkspaceRouteSync>
        }
      />
      <Route
        path="/business/audit"
        element={
          <WorkspaceRouteSync targetScope="enterprise">
            <AuditCenterScreen />
          </WorkspaceRouteSync>
        }
      />
      <Route
        path="/business/connectors"
        element={
          <WorkspaceRouteSync targetScope="enterprise">
            <ConnectorsScreen />
          </WorkspaceRouteSync>
        }
      />
      <Route
        path="/business/memory"
        element={
          <WorkspaceRouteSync targetScope="enterprise">
            <MemoryScreen />
          </WorkspaceRouteSync>
        }
      />
      <Route
        path="/business/organization"
        element={
          <WorkspaceRouteSync targetScope="enterprise">
            <OrganizationScreen />
          </WorkspaceRouteSync>
        }
      />

      {/* Customer Project Portal */}
      <Route path="/customer" element={<Navigate to="/customer/projects" replace />} />
      <Route
        path="/customer/projects"
        element={
          <WorkspaceRouteSync targetScope="user">
            <CustomerPortalScreen />
          </WorkspaceRouteSync>
        }
      />
      <Route
        path="/customer/projects/:projectId"
        element={
          <WorkspaceRouteSync targetScope="user">
            <CustomerPortalScreen />
          </WorkspaceRouteSync>
        }
      />
      <Route
        path="/customer/invitations"
        element={
          <WorkspaceRouteSync targetScope="user">
            <CustomerPortalScreen />
          </WorkspaceRouteSync>
        }
      />

      {/* Personal Workspace */}
      <Route path="/personal" element={<Navigate to="/personal/overview" replace />} />
      <Route
        path="/personal/overview"
        element={
          <WorkspaceRouteSync targetScope="personal">
            <PersonalWorkspaceScreen />
          </WorkspaceRouteSync>
        }
      />
      <Route
        path="/personal/work"
        element={
          <WorkspaceRouteSync targetScope="personal">
            <PersonalWorkScreen />
          </WorkspaceRouteSync>
        }
      />
      <Route
        path="/personal/automation"
        element={
          <WorkspaceRouteSync targetScope="personal">
            <PersonalAutomationScreen />
          </WorkspaceRouteSync>
        }
      />
      <Route
        path="/personal/approvals"
        element={
          <WorkspaceRouteSync targetScope="personal">
            <PersonalApprovalsScreen />
          </WorkspaceRouteSync>
        }
      />
      <Route
        path="/personal/privacy"
        element={
          <WorkspaceRouteSync targetScope="personal">
            <PersonalPrivacyScreen />
          </WorkspaceRouteSync>
        }
      />

      {/* Fallback */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    <ToastContainer />
  </WorkspaceProvider>
);

export function App() {
  return <WorkspaceRoutes />;
}

export default App;
