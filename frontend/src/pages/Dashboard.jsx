import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useProgress } from '../hooks/useProgress';
import hubService from '../services/hubService';
import careerService from '../services/careerService';
import HubCard from '../components/HubCard';
import ProgressBar from '../components/ProgressBar';

const Dashboard = () => {
  const { user, isAdmin } = useAuth();
  const { progress, loading: progressLoading, error: progressError, fetchProgress } = useProgress();
  const [hubs, setHubs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [hubsError, setHubsError] = useState(null);
  const [careerLoading, setCareerLoading] = useState(true);
  const [careerError, setCareerError] = useState(null);
  const [careerInfo, setCareerInfo] = useState({
    selectedCareer: 'Software Developer',
    roadmapProgress: 0,
    nextSkill: 'React.js',
    projectsCompleted: 0,
    interviewReadiness: 0,
  });

  useEffect(() => {
    let mounted = true;
    setHubsError(null);
    setCareerError(null);

    const loadHubs = hubService
      .getHubs()
      .then((data) => {
        if (mounted) setHubs(data);
      })
      .catch((err) => {
        if (mounted) setHubsError(err.message || 'Failed to load hubs.');
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    const loadCareer = careerService
      .getProfile()
      .then((data) => {
        if (mounted && data) {
          setCareerInfo({
            selectedCareer: data.selectedCareer || 'Software Developer',
            roadmapProgress: data.roadmapProgress ?? 0,
            nextSkill:
              data.completedSkills && data.completedSkills.includes('React.js')
                ? 'Node.js & Express'
                : 'React.js',
            projectsCompleted: data.projectsCompleted ?? 0,
            interviewReadiness: data.careerReadiness ?? 0,
          });
        }
      })
      .catch((err) => {
        if (mounted) setCareerError(err.message || 'Could not sync career summary.');
      })
      .finally(() => {
        if (mounted) setCareerLoading(false);
      });

    Promise.allSettled([loadHubs, loadCareer]);

    return () => {
      mounted = false;
    };
  }, []);

  const overallPct = progress?.overallPercentage ?? 0;

  return (
    <div className="dashboard animate-fade-in">
      {/* Hero Welcome Banner */}
      <section className="dashboard-hero">
        <div className="hero-content">
          <div className="hero-badge">
            {isAdmin ? '🛡️ Platform Administration HQ • Full CRUD Access' : `⚡ Student Engineering HQ • Year ${user?.year || 3}`}
          </div>
          <h1 className="hero-title">
            Welcome back, <span>{user?.name || (isAdmin ? 'Administrator' : 'Engineer')}</span>!
          </h1>
          <p className="hero-desc">
            {isAdmin
              ? 'Administrator Console: Manage and publish production-ready capstone projects, review curriculum hubs, and maintain engineering resources for students.'
              : `You are on a ${progress?.streak || 7}-day streak! Continue your deep-dive in the Technical Hub or solve algorithmic challenges in the Coding Hub today.`}
          </p>

          <div className="hero-actions">
            {isAdmin ? (
              <>
                <Link to="/projects" className="btn-primary">
                  Project Management 🛠️
                </Link>
                <Link to="/projects?action=create" className="btn-secondary">
                  + Add New Project 🚀
                </Link>
                <Link to="/project-hub" className="btn-secondary">
                  View Project Hub 👁️
                </Link>
              </>
            ) : (
              <>
                <Link to="/technical-hub" className="btn-primary">
                  Continue Learning <span>→</span>
                </Link>
                <Link to="/coding-hub" className="btn-secondary">
                  Solve Coding Problem ⚡
                </Link>
                <Link to="/project-hub" className="btn-secondary">
                  Explore Project Hub 📁
                </Link>
              </>
            )}
          </div>
        </div>

        <div className="hero-progress-summary">
          <div className="hero-progress-val">{progressLoading ? '…' : `${overallPct}%`}</div>
          <div className="hero-progress-label">
            {isAdmin ? 'Platform Sync Rate' : progressLoading ? 'Syncing Progress...' : 'Overall Completion'}
          </div>
          <div style={{ width: '100%', marginTop: '0.75rem' }}>
            <ProgressBar value={overallPct} height="6px" />
          </div>
          {progressError && (
            <button
              type="button"
              onClick={fetchProgress}
              style={{
                marginTop: '0.5rem',
                fontSize: '0.75rem',
                background: 'transparent',
                color: '#f87171',
                textDecoration: 'underline',
              }}
            >
              Retry sync
            </button>
          )}
        </div>
      </section>

      {/* Stats Metrics Cards */}
      <section className="stats-grid">
        <div className="stat-card">
          <div className="stat-icon-wrapper stat-icon-topics">📚</div>
          <div className="stat-info">
            <span className="stat-val">{progress?.completedTopicsCount ?? 0}</span>
            <span className="stat-label">Topics Completed</span>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon-wrapper stat-icon-quizzes">🎯</div>
          <div className="stat-info">
            <span className="stat-val">{progress?.completedQuizzesCount ?? 0}</span>
            <span className="stat-label">Quizzes Passed</span>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon-wrapper stat-icon-projects">🚀</div>
          <div className="stat-info">
            <span className="stat-val">{progress?.totalProjects ?? 0}</span>
            <span className="stat-label">Showcase Projects</span>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon-wrapper stat-icon-streak">🔥</div>
          <div className="stat-info">
            <span className="stat-val">{progress?.streak ?? 7} Days</span>
            <span className="stat-label">Active Learning Streak</span>
          </div>
        </div>
      </section>

      {/* Career Hub Planning Card */}
      <section style={{ marginBottom: '2.5rem' }}>
        <Link
          to="/career-hub"
          style={{
            display: 'block',
            background: 'linear-gradient(135deg, rgba(8, 18, 44, 0.95) 0%, rgba(4, 10, 28, 0.98) 100%)',
            border: '1px solid rgba(59, 130, 246, 0.35)',
            borderRadius: 'var(--radius-lg)',
            padding: '2rem 2.25rem',
            textDecoration: 'none',
            color: 'inherit',
            transition: 'all 0.25s ease',
            boxShadow: 'var(--card-shadow)',
          }}
          className="career-dashboard-card"
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '1rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
              <span style={{ fontSize: '1.85rem' }}>🎯</span>
              <div>
                <span style={{ fontSize: '0.75rem', textTransform: 'uppercase', color: 'var(--accent)', fontWeight: 800, letterSpacing: '0.6px' }}>
                  STUDENT CAREER ROADMAP & READINESS {careerLoading ? '• SYNCING...' : ''}
                </span>
                <h2 style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--text-primary)', margin: '0.15rem 0 0' }}>
                  Career: {careerInfo.selectedCareer}
                </h2>
                {careerError && (
                  <p style={{ fontSize: '0.78rem', color: '#fbbf24', marginTop: '0.2rem' }}>
                    ⚠️ {careerError}
                  </p>
                )}
              </div>
            </div>
            <span className="btn-primary" style={{ fontSize: '0.85rem', padding: '0.5rem 1.15rem' }}>
              Open Career Hub →
            </span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem', background: 'rgba(15, 23, 42, 0.75)', padding: '1.25rem 1.5rem', borderRadius: 'var(--radius-md)', border: '1px solid rgba(59, 130, 246, 0.25)', boxShadow: '0 1px 3px rgba(0,0,0,0.2)' }}>
            <div>
              <div style={{ fontSize: '0.75rem', textTransform: 'uppercase', color: 'var(--text-muted)', fontWeight: 700 }}>Career Track</div>
              <div style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--text-primary)', marginTop: '0.25rem' }}>{careerInfo.selectedCareer}</div>
            </div>
            <div>
              <div style={{ fontSize: '0.75rem', textTransform: 'uppercase', color: 'var(--text-muted)', fontWeight: 700 }}>Progress</div>
              <div style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--accent)', marginTop: '0.25rem' }}>{careerInfo.roadmapProgress}%</div>
              <div style={{ marginTop: '0.4rem' }}><ProgressBar value={careerInfo.roadmapProgress} height="5px" /></div>
            </div>
            <div>
              <div style={{ fontSize: '0.75rem', textTransform: 'uppercase', color: 'var(--text-muted)', fontWeight: 700 }}>Next Skill</div>
              <div style={{ fontSize: '1.05rem', fontWeight: 800, color: '#fbbf24', marginTop: '0.25rem' }}>⚡ {careerInfo.nextSkill}</div>
            </div>
            <div>
              <div style={{ fontSize: '0.75rem', textTransform: 'uppercase', color: 'var(--text-muted)', fontWeight: 700 }}>Projects Completed</div>
              <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#4ade80', marginTop: '0.25rem' }}>{careerInfo.projectsCompleted}</div>
            </div>
            <div>
              <div style={{ fontSize: '0.75rem', textTransform: 'uppercase', color: 'var(--text-muted)', fontWeight: 700 }}>Interview Readiness</div>
              <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#60a5fa', marginTop: '0.25rem' }}>{careerInfo.interviewReadiness}%</div>
              <div style={{ marginTop: '0.4rem' }}><ProgressBar value={careerInfo.interviewReadiness} height="5px" /></div>
            </div>
          </div>
        </Link>
      </section>

      {/* Admin Project Management Quick Console */}
      {isAdmin && (
        <section
          className="continue-learning-section"
          style={{
            background: 'linear-gradient(135deg, rgba(10, 20, 48, 0.95) 0%, rgba(4, 10, 28, 0.98) 100%)',
            border: '1px solid rgba(59, 130, 246, 0.35)',
            marginBottom: '2.5rem',
            boxShadow: 'var(--card-shadow)',
          }}
        >
          <div className="continue-left">
            <div className="continue-icon" style={{ background: 'rgba(37, 99, 235, 0.18)', color: 'var(--accent)' }}>
              🛡️
            </div>
            <div>
              <div className="continue-title" style={{ color: 'var(--accent)' }}>
                Admin Command Center & Project Governance
              </div>
              <div className="continue-subtitle" style={{ color: 'var(--text-secondary)' }}>
                View real-time telemetry, manage registered students, audit platform activity, and dispatch weekly reports.
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
            <Link
              to="/admin/dashboard"
              className="btn-primary"
              style={{
                padding: '0.65rem 1.3rem',
              }}
            >
              Admin Dashboard 🛡️
            </Link>
            <Link to="/projects" className="btn-secondary" style={{ padding: '0.65rem 1.3rem' }}>
              Project Management 📋
            </Link>
          </div>
        </section>
      )}

      {/* Continue Learning Banner */}
      <section className="continue-learning-section" style={{ marginBottom: '2.5rem' }}>
        <div className="continue-left">
          <div className="continue-icon">💡</div>
          <div>
            <div className="continue-title">Next Recommended Lesson: React Fundamentals</div>
            <div className="continue-subtitle">
              Component Architecture, Virtual DOM diffing & Hooks (useState, useEffect)
            </div>
          </div>
        </div>
        <Link to="/topic/react-fundamentals" className="btn-primary" style={{ padding: '0.65rem 1.4rem' }}>
          Resume Lesson →
        </Link>
      </section>

      {/* Five Hubs Overview Grid */}
      <section style={{ marginBottom: '2.5rem' }}>
        <div className="section-header">
          <div>
            <h2 className="section-title">Explore Your Hubs</h2>
            <p className="section-subtitle">
              Click any hub to access tailored curricula, lessons, and hands-on drills.
            </p>
          </div>
        </div>

        {loading ? (
          <div className="loading-container">
            <div className="spinner"></div>
            <p>Loading Hubs...</p>
          </div>
        ) : hubsError ? (
          <div className="glass-card" style={{ padding: '2rem', textAlign: 'center', color: '#f87171' }}>
            <p style={{ marginBottom: '0.75rem' }}>⚠️ {hubsError}</p>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                setLoading(true);
                setHubsError(null);
                hubService
                  .getHubs()
                  .then((data) => setHubs(data))
                  .catch((err) => setHubsError(err.message || 'Failed to load hubs.'))
                  .finally(() => setLoading(false));
              }}
            >
              Retry
            </button>
          </div>
        ) : (
          <div className="hubs-grid">
            {hubs.map((hub) => {
              const hubPct = progress?.hubStats?.[hub.slug]?.percentage ?? 0;
              return <HubCard key={hub._id || hub.slug} hub={hub} progress={hubPct} />;
            })}
          </div>
        )}
      </section>

      {/* Recent & Recommended Topics Dual Grid */}
      <section className="dual-section-grid">
        <div className="glass-card" style={{ padding: '2rem' }}>
          <div className="section-header" style={{ marginBottom: '1.25rem' }}>
            <h3 style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--text-primary)' }}>🕒 Recently Studied Topics</h3>
          </div>
          <div className="recent-list">
            {progress?.recentTopics && progress.recentTopics.length > 0 ? (
              progress.recentTopics.slice(0, 3).map((t) => {
                const done = progress?.completedTopicsList?.includes(t.slug);
                return (
                  <Link key={t.slug} to={`/topic/${t.slug}`} className="recent-item">
                    <div>
                      <div className="recent-item-title">{t.title}</div>
                      <div className="recent-item-cat">{t.category}</div>
                    </div>
                    {done ? (
                      <span className="topic-completed-indicator">✓ Completed</span>
                    ) : (
                      <span style={{ fontSize: '0.85rem', color: 'var(--accent)', fontWeight: 600 }}>In Progress</span>
                    )}
                  </Link>
                );
              })
            ) : (
              <>
                <Link to="/topic/variables-and-data-types" className="recent-item">
                  <div>
                    <div className="recent-item-title">Variables & Data Types</div>
                    <div className="recent-item-cat">Programming Fundamentals</div>
                  </div>
                  <span style={{ fontSize: '0.85rem', color: 'var(--accent)', fontWeight: 600 }}>Start →</span>
                </Link>

                <Link to="/topic/rest-apis-and-node" className="recent-item">
                  <div>
                    <div className="recent-item-title">Node.js, Express & REST APIs</div>
                    <div className="recent-item-cat">Web Development</div>
                  </div>
                  <span style={{ fontSize: '0.85rem', color: 'var(--accent)', fontWeight: 600 }}>Start →</span>
                </Link>

                <Link to="/topic/arrays-and-dp-essentials" className="recent-item">
                  <div>
                    <div className="recent-item-title">Arrays & Dynamic Programming</div>
                    <div className="recent-item-cat">Data Structures & Algorithms</div>
                  </div>
                  <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Explore →</span>
                </Link>
              </>
            )}
          </div>
        </div>

        <div className="glass-card" style={{ padding: '2rem' }}>
          <div className="section-header" style={{ marginBottom: '1.25rem' }}>
            <h3 style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--text-primary)' }}>⭐ Curated Recommendations</h3>
          </div>
          <div className="recent-list">
            <Link to="/topic/cybersecurity-authentication-jwt" className="recent-item">
              <div>
                <div className="recent-item-title">Authentication & JWT Security</div>
                <div className="recent-item-cat">Cybersecurity</div>
              </div>
              <span className="badge badge-intermediate">Intermediate</span>
            </Link>

            <Link to="/topic/cloud-computing-aws-docker" className="recent-item">
              <div>
                <div className="recent-item-title">Cloud Computing & Docker</div>
                <div className="recent-item-cat">Cloud Computing</div>
              </div>
              <span className="badge badge-intermediate">Intermediate</span>
            </Link>

            <Link to="/coding-hub" className="recent-item">
              <div>
                <div className="recent-item-title">Solve: Two Sum Problem</div>
                <div className="recent-item-cat">DSA Problem Solving</div>
              </div>
              <span className="badge badge-beginner">Easy</span>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
};

export default Dashboard;
