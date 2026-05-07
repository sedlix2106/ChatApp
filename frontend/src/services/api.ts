import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';

// For Android emulator → localhost. Change to your machine IP for physical device.
export const API_URL = __DEV__
  ? 'http://10.0.2.2:5000'              // Android эмулятор
  : 'https://novachat24.ru:8443';       // Prod сервер (HTTPS)

const api = axios.create({ baseURL: `${API_URL}/api`, timeout: 15_000 });

api.interceptors.request.use(async (config) => {
  const token = await AsyncStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401) {
      AsyncStorage.removeItem('token');
    }
    return Promise.reject(err);
  }
);

export const authAPI = {
  login: (email: string, password: string) => api.post('/auth/login', { email, password }),
  register: (username: string, email: string, password: string) =>
    api.post('/auth/register', { username, email, password }),
};

export const userAPI = {
  getMe: () => api.get('/users/me'),
  updateMe: (data: { username?: string; bio?: string }) => api.put('/users/me', data),
  uploadAvatar: (formData: FormData) =>
    api.post('/users/me/avatar', formData, { headers: { 'Content-Type': 'multipart/form-data' } }),
  searchUsers: (q: string) => api.get(`/users/search?q=${encodeURIComponent(q)}`),
  getUser: (id: string) => api.get(`/users/${id}`),
};

export const chatAPI = {
  getChats: () => api.get('/chats'),
  createPrivate: (userId: string) => api.post('/chats/private', { userId }),
  createGroup: (name: string, members: string[]) => api.post('/chats/group', { name, members }),
  leaveChat: (chatId: string) => api.delete(`/chats/${chatId}/leave`),
  addMembers: (chatId: string, userIds: string[]) =>
    api.post(`/chats/${chatId}/members`, { userIds }),
};

export const messageAPI = {
  getMessages: (chatId: string, page = 1) =>
    api.get(`/messages/${chatId}?page=${page}&limit=50`),
  searchMessages: (chatId: string, q: string) =>
    api.get(`/messages/${chatId}/search?q=${encodeURIComponent(q)}`),
  uploadFile: (chatId: string, formData: FormData) =>
    api.post(`/messages/${chatId}/upload`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 60_000,
    }),
  deleteMessage: (messageId: string) => api.delete(`/messages/${messageId}`),
};

export default api;
