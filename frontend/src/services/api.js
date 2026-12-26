import axios from 'axios';

// Use /api by default so Vite's dev proxy forwards cleanly to http://127.0.0.1:8000/api
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api';
const TOKEN_KEY = 'paynest_session_token';

export const getStoredToken = () => localStorage.getItem(TOKEN_KEY);
export const setStoredToken = (token) => {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
};

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 60000,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use(
  (config) => {
    const token = getStoredToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      const requestUrl = error.config?.url || '';
      const isAuthEndpoint =
        requestUrl.includes('/auth/login') ||
        requestUrl.includes('/auth/register') ||
        requestUrl.includes('/auth/recovery');
      if (!isAuthEndpoint) {
        setStoredToken(null);
        window.dispatchEvent(new CustomEvent('paynest:unauthorized'));
      }
    }

    let message;
    if (!error.response) {
      message =
        error.code === 'ECONNABORTED'
          ? 'Request timed out. Please try again.'
          : 'Cannot reach the PENZO backend server (port 8000). Please make sure uvicorn is running.';
    } else {
      message =
        error.response?.data?.detail ||
        error.response?.data?.message ||
        error.message ||
        'An unexpected error occurred.';
    }

    error.userMessage = Array.isArray(message)
      ? message.map((item) => item.msg || String(item)).join(', ')
      : String(message);
    return Promise.reject(error);
  }
);

export default api;
