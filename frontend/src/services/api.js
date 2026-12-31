import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1';

export const API_ORIGIN = API_BASE_URL.replace(/\/api\/v1\/?$/, '');

export const getMediaUrl = (url) => {
  if (!url) return '';
  if (/^https?:\/\//i.test(url)) return url;
  return `${API_ORIGIN}${url.startsWith('/') ? '' : '/'}${url}`;
};

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Add auth token and optional Vault unlock token to requests
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('pixmind_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  const vaultToken = sessionStorage.getItem('pixmind_vault_token');
  if (vaultToken) {
    config.headers['X-Vault-Token'] = vaultToken;
  }

  return config;
});

// Global response error handling
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response && error.response.status === 401) {
      localStorage.removeItem('pixmind_token');
      localStorage.removeItem('pixmind_user');
      sessionStorage.removeItem('pixmind_vault_token');

      if (window.location.pathname !== '/login' && window.location.pathname !== '/signup') {
        window.location.href = '/login';
      }
    }

    if (error.response && error.response.status === 403 && error.response.data?.code === 'VAULT_PIN_REQUIRED') {
      sessionStorage.removeItem('pixmind_vault_token');
    }

    return Promise.reject(error);
  }
);

// Auth API
export const authAPI = {
  register: (data) => api.post('/auth/register', data),
  verifyOTP: (data) => api.post('/auth/verify-otp', data),
  resendOTP: (data) => api.post('/auth/resend-otp', data),
  login: (data) => api.post('/auth/login', data),
  getMe: () => api.get('/auth/me'),
  forgotPassword: (data) => api.post('/auth/forgot-password', data),
  resetPassword: (data) => api.post('/auth/reset-password', data),
};

export const photoAPI = {
  upload: (formData) => api.post('/photos/upload', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  }),
  getAll: () => api.get('/photos'),
  deleteBulk: (photoIds) => api.post('/photos/delete-bulk', { photoIds }),
};

export const privacyAPI = {
  getAlerts: () => api.get('/privacy/alerts'),
  getVault: () => api.get('/privacy/vault'),
  moveToVault: (photoId) => api.patch(`/privacy/${photoId}/move-to-vault`),
  removeFromVault: (photoId) => api.patch(`/privacy/${photoId}/remove-from-vault`),
  dismissAlert: (photoId) => api.patch(`/privacy/${photoId}/dismiss`),
};

export const faceAPI = {
  getPeople: () => api.get('/faces/people'),
  getPersonPhotos: (personId) => api.get(`/faces/person/${encodeURIComponent(personId)}`),
  renamePerson: (personId, name) => api.patch(`/faces/person/${encodeURIComponent(personId)}/rename`, { name }),
  mergePeople: (payload) => api.post('/faces/person/merge', payload),
  splitFaces: (payload) => api.post('/faces/split', payload),
  reassignFace: (faceId, payload) => api.patch(`/faces/${faceId}/reassign`, payload),
  deletePerson: (personId) => api.delete(`/faces/person/${encodeURIComponent(personId)}`),
  getConsent: () => api.get('/faces/consent'),
  updateConsent: (payload) => api.patch('/faces/consent', payload),
  deleteAll: () => api.delete('/faces/all'),
};

export const searchAPI = {
  search: (params) => api.get('/search', { params }),
  getTags: () => api.get('/search/tags'),
  reindex: () => api.post('/search/reindex'),
};

export default api;
