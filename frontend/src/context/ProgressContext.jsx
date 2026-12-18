import React, { createContext, useState, useEffect, useCallback } from 'react';
import progressService from '../services/progressService';
import { invalidateTopicsCache } from '../services/topicService';
import { useAuth } from '../hooks/useAuth';

export const ProgressContext = createContext(null);

const DEFAULT_PROGRESS = {
  overallPercentage: 0,
  completedTopicsCount: 0,
  totalTopicsCount: 14,
  completedQuizzesCount: 0,
  totalQuizzesCount: 7,
  avgQuizScore: 0,
  totalProjects: 0,
  streak: 7,
  hubStats: {
    technical: { total: 14, completed: 0, percentage: 0 },
    skills: { total: 0, completed: 0, percentage: 0 },
    coding: { total: 0, completed: 0, percentage: 0 },
    career: { total: 0, completed: 0, percentage: 0 },
    project: { total: 5, completed: 0, percentage: 0 },
  },
  recentTopics: [],
  completedTopicsList: [],
};

export const ProgressProvider = ({ children }) => {
  const { isAuthenticated, user } = useAuth();
  const [progress, setProgress] = useState(DEFAULT_PROGRESS);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const userId = user?.id || user?._id || null;

  const fetchProgress = useCallback(async () => {
    if (!isAuthenticated || !userId) {
      setProgress(DEFAULT_PROGRESS);
      setError(null);
      return null;
    }

    setLoading(true);
    setError(null);
    try {
      const data = await progressService.getProgress();
      if (data) {
        const normalized = {
          ...DEFAULT_PROGRESS,
          ...data,
          completedTopicsList: Array.isArray(data.progressList)
            ? data.progressList.filter((p) => p.completed).map((p) => p.topicSlug)
            : [],
        };
        setProgress(normalized);
        return normalized;
      }
      return null;
    } catch (err) {
      console.warn('[ProgressContext] Could not fetch progress:', err.message);
      setError(err.message);
      return null;
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, userId]);

  useEffect(() => {
    if (!isAuthenticated || !userId) {
      setProgress(DEFAULT_PROGRESS);
      localStorage.removeItem('hub_local_progress');
      return;
    }
    fetchProgress();
  }, [isAuthenticated, userId, fetchProgress]);

  const markTopicComplete = async (topicSlug, hubSlug = 'technical') => {
    if (!isAuthenticated) {
      throw new Error('Please sign in to save your lesson progress.');
    }

    await progressService.updateProgress({
      topicSlug,
      hubSlug,
      completed: true,
    });
    invalidateTopicsCache();
    await fetchProgress();
    return true;
  };

  // Quiz submission on /quizzes/:id/submit already saves Progress in MongoDB;
  // refresh ProgressContext from backend rather than issuing a duplicate POST /progress.
  const submitQuizProgress = async () => {
    if (!isAuthenticated) return null;
    invalidateTopicsCache();
    return await fetchProgress();
  };

  return (
    <ProgressContext.Provider
      value={{
        progress,
        loading,
        error,
        fetchProgress,
        markTopicComplete,
        submitQuizProgress,
      }}
    >
      {children}
    </ProgressContext.Provider>
  );
};
