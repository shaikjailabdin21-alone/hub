import React, { useState, useEffect, Suspense, lazy } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ProgressProvider } from './context/ProgressContext';
import { ThemeProvider } from './context/ThemeContext';
import { useAuth } from './hooks/useAuth';
import Navbar from './components/Navbar';
import Sidebar from './components/Sidebar';
import Footer from './components/Footer';
import ProtectedRoute from './components/ProtectedRoute';

// Route-level code splitting so Login / initial shell never downloads unused hub data
const Login = lazy(() => import('./pages/Login'));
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
const FloatingAiChatbot = lazy(() => import('./components/FloatingAiChatbot'));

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

function LazyAiChatbot() {
  const [mounted, setMounted] = useState(false);
  const [openOnMount, setOpenOnMount] = useState(false);

  useEffect(() => {
    const handleOpenEvent = () => {
      setOpenOnMount(true);
      setMounted(true);
    };
    window.addEventListener('open-ai-chatbot', handleOpenEvent);
    return () => window.removeEventListener('open-ai-chatbot', handleOpenEvent);
  }, []);

  if (mounted) {
    return (
      <Suspense fallback={null}>
        <FloatingAiChatbot initialOpen={openOnMount} />
      </Suspense>
    );
  }

  return (
    <button
      type="button"
      onClick={() => {
        setOpenOnMount(true);
        setMounted(true);
      }}
      aria-label="Open AI Career & Roadmap Advisor"
      title="Chat with AI Career & Roadmap Advisor"
      style={{
        position: 'fixed',
        bottom: '24px',
        right: '24px',
        width: '58px',
        height: '58px',
        borderRadius: '50%',
        background: 'linear-gradient(135deg, #1d4ed8 0%, #2563eb 50%, #00d4ff 100%)',
        color: '#ffffff',
        border: '2px solid rgba(255, 255, 255, 0.35)',
        boxShadow: '0 8px 24px rgba(37, 99, 235, 0.4), 0 2px 6px rgba(15, 23, 42, 0.15)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        cursor: 'pointer',
        zIndex: 1050,
        fontSize: '1.5rem',
      }}
    >
      ✨
    </button>
  );
}

// Main authenticated application shell with Sidebar, Navbar, Footer, and lazy AI Chatbot
function MainLayout({ children }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className="app-container">
      {/* Animated Black & Royal Blue Aurora Dynamic Background */}
      <div className="aurora-ambient-container" aria-hidden="true">
        <div className="aurora-beam aurora-beam-1" />
        <div className="aurora-beam aurora-beam-2" />
        <div className="aurora-beam aurora-beam-3" />
        <div className="aurora-beam aurora-beam-4" />
        <div className="aurora-cyber-grid" />
        <div className="aurora-vignette" />
      </div>

      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className="main-content-wrapper">
        <Navbar onToggleSidebar={() => setSidebarOpen((prev) => !prev)} />
        <main className="main-content">
          {children}
          <Footer />
        </main>
      </div>

      <LazyAiChatbot />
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
