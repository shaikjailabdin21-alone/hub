import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { technicalCategories, TECHNICAL_TOPICS_COUNT } from '../data/technicalMeta';
import topicService from '../services/topicService';
import TopicCard from '../components/TopicCard';
import SearchBar from '../components/SearchBar';
import { useProgress } from '../hooks/useProgress';

const MATCHES_CATEGORY = (topicCategory, selectedCategory) => {
  if (!selectedCategory || selectedCategory === 'All') return true;
  if (selectedCategory === 'DSA') {
    return topicCategory === 'DSA' || topicCategory === 'Data Structures & Algorithms';
  }
  if (selectedCategory === 'AI & ML') {
    return topicCategory === 'AI & ML' || topicCategory === 'AI & Machine Learning';
  }
  if (selectedCategory === 'Software Engineering') {
    return [
      'Software Engineering',
      'Programming Fundamentals',
      'Cloud Computing',
      'Cybersecurity',
    ].includes(topicCategory);
  }
  return topicCategory === selectedCategory;
};

const TechnicalHub = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialCategory = searchParams.get('category') || 'All';
  const initialSearch = searchParams.get('search') || '';

  const [activeCategory, setActiveCategory] = useState(initialCategory);
  const [searchQuery, setSearchQuery] = useState(initialSearch);
  const [allTopics, setAllTopics] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const { progress } = useProgress();

  const loadTopics = useCallback((forceRefresh = false) => {
    setLoading(true);
    setError(null);
    topicService
      .getTopics({ hub: 'technical' }, forceRefresh)
      .then((data) => {
        setAllTopics(data || []);
      })
      .catch((err) => {
        setError(err.message || 'Failed to load technical topics.');
        setAllTopics([]);
      })
      .finally(() => setLoading(false));
  }, []);

  // Fetch Technical Hub topics once on mount and filter client-side for zero keystroke API spam
  useEffect(() => {
    loadTopics(false);
  }, [loadTopics]);

  const topics = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allTopics.filter((t) => {
      if (!MATCHES_CATEGORY(t.category, activeCategory)) return false;
      if (!q) return true;
      return (
        t.title?.toLowerCase().includes(q) ||
        t.description?.toLowerCase().includes(q) ||
        t.category?.toLowerCase().includes(q)
      );
    });
  }, [allTopics, activeCategory, searchQuery]);

  const handleCategoryClick = (cat) => {
    setActiveCategory(cat);
    const nextParams = new URLSearchParams(searchParams);
    if (cat === 'All') {
      nextParams.delete('category');
    } else {
      nextParams.set('category', cat);
    }
    setSearchParams(nextParams);
  };

  const handleSearchChange = (val) => {
    setSearchQuery(val);
    const nextParams = new URLSearchParams(searchParams);
    if (val) {
      nextParams.set('search', val);
    } else {
      nextParams.delete('search');
    }
    setSearchParams(nextParams);
  };

  const completedList = progress?.completedTopicsList || [];
  const completedCount =
    completedList.length > 0
      ? completedList.length
      : allTopics.filter((t) => t.isCompleted).length;

  return (
    <div className="page-container technical-hub-page animate-fade-in">
      {/* Full-Frame Dashboard Hero Banner */}
      <section className="hub-hero">
        <div className="hub-hero-header">
          <div className="hub-hero-icon" style={{ background: 'var(--accent-gradient)' }}>
            💻
          </div>
          <div className="hub-hero-text-block">
            <span className="hub-hero-badge">ENGINEERING CURRICULUM</span>
            <h1 className="hub-hero-title">Technical Hub</h1>
            <p className="hub-hero-desc">
              Comprehensive computer science and software fundamentals, web development, DSA,
              systems and modern AI.
            </p>
          </div>
        </div>

        {/* Core Statistics Row */}
        <div className="hub-stats-row">
          <div className="hub-stat-card">
            <span className="hub-stat-num">14</span>
            <span className="hub-stat-text">Core Topics</span>
          </div>
          <div className="hub-stat-card">
            <span className="hub-stat-num">9</span>
            <span className="hub-stat-text">CS Domains</span>
          </div>
          <div className="hub-stat-card">
            <span className="hub-stat-num">{completedCount}</span>
            <span className="hub-stat-text">Completed</span>
          </div>
          <div className="hub-stat-card">
            <span className="hub-stat-num">100%</span>
            <span className="hub-stat-text">Free & Open</span>
          </div>
        </div>
      </section>

      {/* Filter and Search Bar */}
      <section className="filter-search-bar">
        <SearchBar
          value={searchQuery}
          onChange={handleSearchChange}
          placeholder="Search technical topics, e.g. React, MongoDB, Arrays..."
        />
        <div className="results-count-pill">
          Showing <strong>{topics.length}</strong> of {allTopics.length || TECHNICAL_TOPICS_COUNT} modules
        </div>
      </section>

      {/* Category Filter Tabs */}
      <div className="category-tabs" role="tablist" aria-label="Technical Categories">
        {technicalCategories.map((cat) => (
          <button
            key={cat}
            type="button"
            className={`category-tab ${activeCategory === cat ? 'active' : ''}`}
            onClick={() => handleCategoryClick(cat)}
            role="tab"
            aria-selected={activeCategory === cat}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Topic Cards Full-Width Multi-Column Grid */}
      {loading ? (
        <div className="loading-container">
          <div className="spinner"></div>
          <p>Filtering curricula...</p>
        </div>
      ) : error ? (
        <div className="glass-card" style={{ padding: '3rem 2rem', textAlign: 'center', color: '#f87171' }}>
          <h3>Unable to load Technical Hub topics</h3>
          <p style={{ marginTop: '0.5rem' }}>{error}</p>
          <button type="button" className="btn-secondary" onClick={() => loadTopics(true)} style={{ marginTop: '1rem' }}>
            Retry
          </button>
        </div>
      ) : topics.length === 0 ? (
        <div
          className="glass-card"
          style={{ padding: '3.5rem 2rem', textAlign: 'center', color: 'var(--text-muted)' }}
        >
          <h3>No topics found matching "{searchQuery}"</h3>
          <p style={{ marginTop: '0.5rem' }}>Try clearing your search query or choosing another category.</p>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => {
              setActiveCategory('All');
              setSearchQuery('');
            }}
            style={{ marginTop: '1.25rem' }}
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="topics-grid">
          {topics.map((topic) => {
            const isCompleted = Boolean(
              topic.isCompleted || completedList.includes(topic.slug || topic.id)
            );
            return (
              <TopicCard
                key={topic._id || topic.id || topic.slug}
                topic={{ ...topic, isCompleted }}
                hubSlug="technical"
              />
            );
          })}
        </div>
      )}
    </div>
  );
};

export default TechnicalHub;
