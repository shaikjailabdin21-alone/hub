import React, { Suspense, lazy } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ProgressProvider } from './context/ProgressContext';
import { ThemeProvider } from './context/ThemeContext';
import { useAuth } from './hooks/useAuth';
import ProtectedRoute from './components/ProtectedRoute';
// Eagerly keep Login in the initial route so '/' -> '/login' never suffers a chunk waterfall
import Login from './pages/Login';

// Lazy-load the authenticated shell and internal routes to eliminate unused initial JS/CSS
const MainLayout = lazy(() => import('./components/MainLayout'));
const Register = lazy(() => import('./pages/Register'));
const ForgotPassword = lazy(() => import('./pages/ForgotPassword'));
const ResetPassword = lazy(() => import('./pages/ResetPassword'));

const Dashboard = lazy(() => import('./pages/Dashboard'));
const TechnicalHub = lazy(() => import('./pages/TechnicalHub'));
const SkillsHub = lazy(() => import('./pages/SkillsHub'));
const CodingHub = lazy(() => import('./pages/CodingHub'));
const CareerHub = lazy(() => import('./pages/CareerHub'));
const ProjectHub = lazy(() => import('./pages/ProjectHub'));
const Topic = lazy(() => import('./pages/Topic'));
const Quiz = lazy(() => import('./pages/Quiz'));
const Projects = lazy(() => import('./pages/Projects'));
const Progress = lazy(() => import('./pages/Progress'));
const Help = lazy(() => import('./pages/Help'));
const Community = lazy(() => import('./pages/Community'));
const Info = lazy(() => import('./pages/Info'));
const AdminDashboard = lazy(() => import('./pages/AdminDashboard'));
const DeveloperToolsPage = lazy(() => import('./pages/DeveloperToolsPage'));

function PageFallback() {
  return (
    <div
      className="loading-container"
      style={{
        minHeight: '55vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <div className="spinner" />
      <p style={{ marginTop: '0.75rem', color: '#94a3b8', fontSize: '0.9rem' }}>Loading workspace...</p>
    </div>
  );
}

function AppRoutes() {
  const { isAuthenticated, isAdmin } = useAuth();

  return (
    <Suspense fallback={<PageFallback />}>
      <Routes>
      {/* Entry Root: Always show Login page first when not authenticated; redirect to Admin or Student Dashboard when logged in */}
      <Route
        path="/"
        element={<Navigate to={isAuthenticated ? (isAdmin ? '/admin' : '/dashboard') : '/login'} replace />}
      />

      {/* Public Authentication Pages (Clean, focused UI without internal navigation) */}
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />

      {/* Protected Internal Website Routes */}
      <Route
        path="/dashboard"
        element={
          <ProtectedRoute>
            <MainLayout>
              <Dashboard />
            </MainLayout>
          </ProtectedRoute>
        }
      />

      {/* Technical Hub */}
      <Route
        path="/technical-hub"
        element={
          <ProtectedRoute>
            <MainLayout>
              <TechnicalHub />
            </MainLayout>
          </ProtectedRoute>
        }
      />
      <Route path="/technical-skills" element={<Navigate to="/technical-hub" replace />} />

      {/* Skills Hub */}
      <Route
        path="/skills-hub"
        element={
          <ProtectedRoute>
            <MainLayout>
              <SkillsHub />
            </MainLayout>
          </ProtectedRoute>
        }
      />

      {/* Coding Hub */}
      <Route
        path="/coding-hub"
        element={
          <ProtectedRoute>
            <MainLayout>
              <CodingHub />
            </MainLayout>
          </ProtectedRoute>
        }
      />

      {/* Developer Tools */}
      <Route
        path="/developer-tools"
        element={
          <ProtectedRoute>
            <MainLayout>
              <DeveloperToolsPage />
            </MainLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/developer-tools/:toolId"
        element={
          <ProtectedRoute>
            <MainLayout>
              <DeveloperToolsPage />
            </MainLayout>
          </ProtectedRoute>
        }
      />
      <Route path="/tools" element={<Navigate to="/developer-tools" replace />} />
      <Route
        path="/tools/:toolId"
        element={
          <ProtectedRoute>
            <MainLayout>
              <DeveloperToolsPage />
            </MainLayout>
          </ProtectedRoute>
        }
      />

      {/* Career Hub */}
      <Route
        path="/career-hub"
        element={
          <ProtectedRoute>
            <MainLayout>
              <CareerHub />
            </MainLayout>
          </ProtectedRoute>
        }
      />

      {/* Project Hub */}
      <Route
        path="/project-hub"
        element={
          <ProtectedRoute>
            <MainLayout>
              <ProjectHub />
            </MainLayout>
          </ProtectedRoute>
        }
      />
      {/* Project Management (Admin only) */}
      <Route
        path="/projects"
        element={
          <ProtectedRoute adminOnly={true}>
            <MainLayout>
              <Projects />
            </MainLayout>
          </ProtectedRoute>
        }
      />
      <Route path="/management-hub" element={<Navigate to="/projects" replace />} />

      {/* Topic & Quiz Reader */}
      <Route
        path="/topic/:topicSlug"
        element={
          <ProtectedRoute>
            <MainLayout>
              <Topic />
            </MainLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/quiz/:topicSlug"
        element={
          <ProtectedRoute>
            <MainLayout>
              <Quiz />
            </MainLayout>
          </ProtectedRoute>
        }
      />

      {/* Progress & Analytics */}
      <Route
        path="/progress"
        element={
          <ProtectedRoute>
            <MainLayout>
              <Progress />
            </MainLayout>
          </ProtectedRoute>
        }
      />

      {/* Community, Help & Info */}
      <Route
        path="/community"
        element={
          <ProtectedRoute>
            <MainLayout>
              <Community />
            </MainLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/help"
        element={
          <ProtectedRoute>
            <MainLayout>
              <Help />
            </MainLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/info"
        element={
          <ProtectedRoute>
            <MainLayout>
              <Info />
            </MainLayout>
          </ProtectedRoute>
        }
      />

      {/* Admin Dashboard — Protected + Admin Role only */}
      <Route
        path="/admin"
        element={
          <ProtectedRoute adminOnly={true}>
            <MainLayout>
              <AdminDashboard />
            </MainLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/dashboard"
        element={
          <ProtectedRoute adminOnly={true}>
            <MainLayout>
              <AdminDashboard />
            </MainLayout>
          </ProtectedRoute>
        }
      />

      {/* Fallback route: Always redirect unauthenticated users to /login, and authenticated to /dashboard */}
      <Route
        path="*"
        element={<Navigate to={isAuthenticated ? '/dashboard' : '/login'} replace />}
      />
      </Routes>
    </Suspense>
  );
}

function App() {
  return (
    <Router>
      <ThemeProvider>
        <AuthProvider>
          <ProgressProvider>
            <AppRoutes />
          </ProgressProvider>
        </AuthProvider>
      </ThemeProvider>
    </Router>
  );
}

export default App;
