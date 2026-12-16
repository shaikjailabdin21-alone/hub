import React, { createContext, useState, useEffect, useCallback } from 'react';
import authService from '../services/authService';

export const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => authService.getCurrentUser());
  const [token, setToken] = useState(() => authService.getToken());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const clearSessionState = useCallback(() => {
    authService.logout();
    setUser(null);
    setToken(null);
  }, []);

  useEffect(() => {
    let isMounted = true;
    const storedToken = authService.getToken();

    // Always verify active session (token in localStorage or HttpOnly cookie)
    authService
      .getMe()
      .then((res) => {
        if (!isMounted) return;
        if (res && res.user) {
          setUser(res.user);
          if (storedToken) {
            setToken(storedToken);
          } else {
            // Authenticated via HttpOnly cookie without localStorage token
            setToken('cookie-session');
          }
          localStorage.setItem('hub_user_profile', JSON.stringify(res.user));
        }
      })
      .catch((err) => {
        if (!isMounted) return;
        const status = err.response?.status;
        if (status === 401 || status === 403) {
          localStorage.removeItem('hub_auth_token');
          localStorage.removeItem('hub_user_profile');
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
    setLoading(true);
    setError(null);
    try {
      const data = await authService.login({ email, password });
      setUser(data.user);
      setToken(data.token || 'cookie-session');
      return data;
    } catch (err) {
      const msg = err.message || 'Login failed. Please check your credentials.';
      setError(msg);
      throw new Error(msg);
    } finally {
      setLoading(false);
    }
  };

  const register = async (userData) => {
    setLoading(true);
    setError(null);
    try {
      const data = await authService.register(userData);
      setUser(data.user);
      setToken(data.token || 'cookie-session');
      return data;
    } catch (err) {
      const msg = err.message || 'Registration failed. Please check all fields.';
      setError(msg);
      throw new Error(msg);
    } finally {
      setLoading(false);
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
