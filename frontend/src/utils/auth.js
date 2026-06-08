import { authApi } from '../services/api';

export function saveSession(token, user) {
  localStorage.setItem('savs_token', token);
  localStorage.setItem('savs_user', JSON.stringify(user));
}

export function clearSession() {
  localStorage.removeItem('savs_token');
  localStorage.removeItem('savs_user');
}

export function getStoredUser() {
  try {
    return JSON.parse(localStorage.getItem('savs_user') || 'null');
  } catch {
    return null;
  }
}

export async function requireAuth(navigate) {
  const token = localStorage.getItem('savs_token');
  if (!token) {
    navigate('/lecturer/login');
    return null;
  }

  try {
    const { data } = await authApi.me();
    saveSession(token, data);
    return data;
  } catch {
    clearSession();
    navigate('/lecturer/login');
    return null;
  }
}
