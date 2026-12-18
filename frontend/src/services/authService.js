import api, { extractErrorMessage } from './api';

const SESSION_HINT_KEY = 'hub_session_hint';
let pendingMePromise = null;

export const register = async (userData) => {
  try {
    const response = await api.post('/auth/register', userData);
    if (response.data && response.data.user) {
      localStorage.setItem(SESSION_HINT_KEY, '1');
      localStorage.setItem('hub_user_profile', JSON.stringify(response.data.user));
    }
    if (response.data && response.data.token) {
      localStorage.setItem('hub_auth_token', response.data.token);
    }
    return response.data;
  } catch (error) {
    throw new Error(extractErrorMessage(error, 'Registration failed.'));
  }
};

export const login = async (credentials) => {
  try {
    const response = await api.post('/auth/login', credentials);
    if (response.data && response.data.user) {
      localStorage.setItem(SESSION_HINT_KEY, '1');
      localStorage.setItem('hub_user_profile', JSON.stringify(response.data.user));
    }
    if (response.data && response.data.token) {
      localStorage.setItem('hub_auth_token', response.data.token);
    }
    return response.data;
  } catch (error) {
    throw new Error(extractErrorMessage(error, 'Login failed.'));
  }
};

export const getMe = async () => {
  if (pendingMePromise) return pendingMePromise;
  pendingMePromise = api
    .get('/auth/me')
    .then((response) => {
      if (response.data && response.data.user) {
        localStorage.setItem(SESSION_HINT_KEY, '1');
        localStorage.setItem('hub_user_profile', JSON.stringify(response.data.user));
      }
      return response.data;
    })
    .finally(() => {
      pendingMePromise = null;
    });
  return pendingMePromise;
};

export const updateProfile = async (profileData) => {
  try {
    const response = await api.put('/auth/profile', profileData);
    if (response.data && response.data.user) {
      localStorage.setItem('hub_user_profile', JSON.stringify(response.data.user));
    }
    return response.data;
  } catch (error) {
    throw new Error(extractErrorMessage(error, 'Failed to update profile.'));
  }
};

export const forgotPassword = async (email) => {
  try {
    const response = await api.post('/auth/forgot-password', { email });
    return response.data;
  } catch (error) {
    throw new Error(extractErrorMessage(error, 'Failed to send password reset instructions.'));
  }
};

export const resetPassword = async (token, password) => {
  try {
    const response = await api.post('/auth/reset-password', { token, password });
    return response.data;
  } catch (error) {
    throw new Error(extractErrorMessage(error, 'Failed to reset password.'));
  }
};

export const logout = () => {
  pendingMePromise = null;
  localStorage.removeItem('hub_auth_token');
  localStorage.removeItem('hub_user_profile');
  localStorage.removeItem(SESSION_HINT_KEY);
  localStorage.removeItem('hub_local_progress');
  localStorage.removeItem('hub_student_career_profile');
  api.post('/auth/logout', null, { timeout: 6000 }).catch(() => {});
};

export const getCurrentUser = () => {
  try {
    const userStr = localStorage.getItem('hub_user_profile');
    return userStr ? JSON.parse(userStr) : null;
  } catch (e) {
    return null;
  }
};

export const isAdmin = () => {
  const user = getCurrentUser();
  return Boolean(user && user.role === 'admin');
};

export const getToken = () => {
  const tok = localStorage.getItem('hub_auth_token');
  return tok && tok !== 'null' && tok !== 'undefined' ? tok : null;
};

export const hasSessionHint = () => {
  return Boolean(getToken() || getCurrentUser() || localStorage.getItem(SESSION_HINT_KEY));
};

export default {
  register,
  login,
  getMe,
  updateProfile,
  forgotPassword,
  resetPassword,
  logout,
  getCurrentUser,
  isAdmin,
  getToken,
  hasSessionHint,
};
