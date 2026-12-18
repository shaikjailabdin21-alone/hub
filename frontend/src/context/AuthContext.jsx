import React, { createContext, useState, useEffect, useCallback } from 'react';
import authService from '../services/authService';

export const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => authService.getCurrentUser());
  const [token, setToken] = useState(() => {
    const storedTok = authService.getToken();
    if (storedTok) return storedTok;
    return authService.getCurrentUser() ? 'cookie-session' : null;
  });
  // Only block rendering while loading when a session hint exists without cached user profile
  const [loading, setLoading] = useState(() =>
    Boolean(authService.hasSessionHint() && !authService.getCurrentUser())
  );
  const [error, setError] = useState(null);

  const clearSessionState = useCallback(() => {
    authService.logout();
    setUser(null);
    setToken(null);
  }, []);

  useEffect(() => {
    let isMounted = true;
    const hasHint = authService.hasSessionHint();
    const storedToken = authService.getToken();

    // Anonymous visitors without a session hint render immediately without hitting sleeping backend
    if (!hasHint) {
      setLoading(false);
      return () => {
        isMounted = false;
      };
    }

    // Verify existing session asynchronously without blocking initial shell or login UI
    authService
      .getMe()
      .then((res) => {
        if (!isMounted) return;
        if (res && res.user) {
          setUser(res.user);
          setToken(storedToken || 'cookie-session');
        }
      })
      .catch((err) => {
        if (!isMounted) return;
        const status = err.response?.status;
        if (status === 401 || status === 403) {
          localStorage.removeItem('hub_auth_token');
          localStorage.removeItem('hub_user_profile');
          localStorage.removeItem('hub_session_hint');
          setUser(null);
          setToken(null);
        } else if (storedToken) {
          console.warn('[AuthContext] Session check encountered network/server error:', err.message);
        }
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    const handleAuthExpired = () => {
      setUser(null);
      setToken(null);
      setError('Your session expired. Please sign in again.');
    };
    window.addEventListener('hub:auth-expired', handleAuthExpired);
    return () => window.removeEventListener('hub:auth-expired', handleAuthExpired);
  }, []);

  const login = async (email, password) => {
    setError(null);
    try {
      const data = await authService.login({ email, password });
      setUser(data.user);
      setToken(data.token || 'cookie-session');
      setLoading(false);
      return data;
    } catch (err) {
      const msg = err.message || 'Login failed. Please check your credentials.';
      setError(msg);
      throw new Error(msg);
    }
  };

  const register = async (userData) => {
    setError(null);
    try {
      const data = await authService.register(userData);
      setUser(data.user);
      setToken(data.token || 'cookie-session');
      setLoading(false);
      return data;
    } catch (err) {
      const msg = err.message || 'Registration failed. Please check all fields.';
      setError(msg);
      throw new Error(msg);
    }
  };

  const logout = () => {
    clearSessionState();
    setError(null);
  };

  const isAuthenticated = Boolean(token && user);
  const isAdmin = Boolean(user && user.role === 'admin');

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        error,
        isAuthenticated,
        isAdmin,
        login,
        register,
        logout,
        setUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};
