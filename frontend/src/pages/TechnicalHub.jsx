import React, { useState, useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { technicalCategories, technicalTopics } from '../data/technicalData';
import topicService from '../services/topicService';
import TopicCard from '../components/TopicCard';
import SearchBar from '../components/SearchBar';
import { useProgress } from '../hooks/useProgress';

const TechnicalHub = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialCategory = searchParams.get('category') || 'All';
  const initialSearch = searchParams.get('search') || '';

  const [activeCategory, setActiveCategory] = useState(initialCategory);
  const [searchQuery, setSearchQuery] = useState(initialSearch);
  const [topics, setTopics] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const { progress } = useProgress();

  const loadTopics = () => {
    setLoading(true);
    setError(null);
    topicService
      .getTopics({
        hub: 'technical',
        category: activeCategory,
        search: searchQuery,
      })
      .then((data) => {
        setTopics(data || []);
      })
      .catch((err) => {
        setError(err.message || 'Failed to load technical topics.');
        setTopics([]);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadTopics();
  }, [activeCategory, searchQuery]);

  const handleCategoryClick = (cat) => {
    setActiveCategory(cat);
    if (cat === 'All') {
      searchParams.delete('category');
    } else {
      searchParams.set('category', cat);
    }
    setSearchParams(searchParams);
  };

  const handleSearchChange = (val) => {
    setSearchQuery(val);
    if (val) {
      searchParams.set('search', val);
    } else {
      searchParams.delete('search');
    }
    setSearchParams(searchParams);
  };

  const completedList = progress?.completedTopicsList || [];
  const completedCount =
    completedList.length > 0
      ? completedList.length
      : topics.filter((t) => t.isCompleted).length;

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
          Showing <strong>{topics.length}</strong> of {technicalTopics.length} modules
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
          <button type="button" className="btn-secondary" onClick={loadTopics} style={{ marginTop: '1rem' }}>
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
