import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('savs_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export const authApi = {
  login: (username, password) => api.post('/auth/login', { username, password }),
  register: (data) => api.post('/auth/register', data),
  me: () => api.get('/auth/me'),
};

export const courseApi = {
  list: () => api.get('/courses'),
  get: (id) => api.get(`/courses/${id}`),
  create: (data) => api.post('/courses', data),
  lectures: (courseId) => api.get(`/courses/${courseId}/lectures`),
  getLecture: (courseId, lectureId) => api.get(`/courses/${courseId}/lectures/${lectureId}`),
  createLecture: (courseId, data) => api.post(`/courses/${courseId}/lectures`, data),
  updateLecture: (courseId, lectureId, data) => api.put(`/courses/${courseId}/lectures/${lectureId}`, data),
  deleteLecture: (courseId, lectureId) => api.delete(`/courses/${courseId}/lectures/${lectureId}`),
  students: (courseId) => api.get(`/courses/${courseId}/students`),
  enrollStudent: (courseId, data) => api.post(`/courses/${courseId}/enrollments`, data),
  unenrollStudent: (courseId, studentId) => api.delete(`/courses/${courseId}/enrollments/${studentId}`),
  importEnrollments: (courseId, file) => {
    const formData = new FormData();
    formData.append('file', file);
    return api.post(`/courses/${courseId}/enrollments/import`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
};

export const studentApi = {
  list: (courseId) => api.get('/students', { params: courseId ? { course_id: courseId } : {} }),
  get: (id) => api.get(`/students/${id}`),
  create: (data) => api.post('/students', data),
  update: (id, data) => api.put(`/students/${id}`, data),
  delete: (id) => api.delete(`/students/${id}`),
};

export const attendanceApi = {
  activeSession: (lectureId) => api.get(`/attendance/lectures/${lectureId}/active-session`),
  lectures: (courseId) =>
    api.get('/attendance/lectures', { params: courseId ? { course_id: courseId } : {} }),
  startSession: (lectureId, question) =>
    api.post(`/attendance/lectures/${lectureId}/start-session`, { challenge_question: question }),
  refreshSession: (sessionId, question) =>
    api.post(`/attendance/sessions/${sessionId}/refresh`, { challenge_question: question }),
  endSession: (sessionId) => api.post(`/attendance/sessions/${sessionId}/end`),
  sessionRecords: (sessionId) => api.get(`/attendance/sessions/${sessionId}/records`),
  createPrompt: (sessionId, data) => api.post(`/attendance/sessions/${sessionId}/prompts`, data),
  activePrompts: (sessionId) => api.get(`/attendance/sessions/${sessionId}/prompts`),
  submitVerification: (sessionId, data) =>
    api.post(`/attendance/sessions/${sessionId}/verify`, data),
  quickCheckin: (data) => api.post('/attendance/quick-checkin', data),
  lecturerCheckin: (sessionId, registration_number) =>
    api.post(`/attendance/sessions/${sessionId}/lecturer-checkin`, { registration_number }),
  activeSessions: () => api.get('/attendance/sessions/active'),
  stats: (courseId) =>
    api.get('/attendance/stats', { params: courseId ? { course_id: courseId } : {} }),
  analytics: (courseId) =>
    api.get('/attendance/analytics', { params: courseId ? { course_id: courseId } : {} }),
  exportReport: (courseId, format) =>
    api.get(`/attendance/courses/${courseId}/export`, {
      params: { format },
      responseType: 'blob',
    }),
  fraudAlerts: ({ courseId, grouped } = {}) =>
    api.get('/attendance/fraud-alerts', {
      params: {
        ...(courseId ? { course_id: courseId } : {}),
        ...(grouped ? { grouped: true } : {}),
      },
    }),
  resolveAlert: (id) => api.post(`/attendance/fraud-alerts/${id}/resolve`),
  resolveAlertGroup: (ids) =>
    api.post(`/attendance/fraud-alerts/${ids[0]}/resolve?group=true`, { ids }),
};

export default api;
