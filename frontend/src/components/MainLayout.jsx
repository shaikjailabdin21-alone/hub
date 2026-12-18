import React, { useState, useEffect, Suspense, lazy } from 'react';
import Navbar from './Navbar';
import Sidebar from './Sidebar';
import Footer from './Footer';
import '../styles/navbar.css';
import '../styles/sidebar.css';
import '../styles/dashboard.css';
import '../styles/hubs.css';
import '../styles/cards.css';
import '../styles/responsive.css';

const FloatingAiChatbot = lazy(() => import('./FloatingAiChatbot'));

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

export default function MainLayout({ children }) {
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
