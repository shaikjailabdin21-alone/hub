import axios from 'axios';

const normalizeApiUrl = (raw) => {
  const trimmed = (raw || '').trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  return trimmed.endsWith('/api') ? trimmed : `${trimmed}/api`;
};

const configuredApiUrl = normalizeApiUrl(import.meta.env.VITE_API_URL);
const isLocalDev =
  import.meta.env.DEV &&
  typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

const baseURL = isLocalDev
  ? (configuredApiUrl || '/api')
  : (configuredApiUrl || 'https://hub-okzt.onrender.com/api');

const api = axios.create({
  baseURL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 30000,
});

export const extractErrorMessage = (error, fallback = 'Request failed. Please try again.') => {
  if (!error) return fallback;
  if (error.code === 'ECONNABORTED') {
    return 'Request timed out while contacting the server. Please try again.';
  }
  if (!error.response) {
    return 'Cannot connect to server. Please check your network connection or backend status.';
  }
  const serverMsg = error.response.data?.message || error.response.data?.error;
  if (serverMsg) return serverMsg;

  switch (error.response.status) {
    case 400:
      return 'Invalid request data. Please check your inputs.';
    case 401:
      return 'Your session has expired. Please sign in again.';
    case 403:
      return 'Access denied. You do not have permission for this action.';
    case 404:
      return 'Requested resource was not found.';
    case 500:
      return 'Server error occurred. Please try again shortly.';
    default:
      return error.message || fallback;
  }
};

// Inject JWT Bearer Token when present in localStorage (works alongside HttpOnly cookies)
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('hub_auth_token');
    if (token && token !== 'null' && token !== 'undefined') {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Handle 401 session expiry cleanly via event without full-page reload loops
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response && error.response.status === 401) {
      const reqUrl = error.config?.url || '';
      const isAuthCredentialAttempt =
        reqUrl.includes('/auth/login') ||
        reqUrl.includes('/auth/register') ||
        reqUrl.includes('/auth/me');

      if (!isAuthCredentialAttempt) {
        localStorage.removeItem('hub_auth_token');
        localStorage.removeItem('hub_user_profile');
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('hub:auth-expired'));
        }
      }
    }
    return Promise.reject(error);
  }
);

export { baseURL };
export default api;
