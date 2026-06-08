import api from '../services/api';

function filenameFromDisposition(header, fallback) {
  if (!header) return fallback;
  const match = header.match(/filename="?([^"]+)"?/);
  return match?.[1] || fallback;
}

export async function downloadCourseExport(courseId, format) {
  const response = await api.get(`/attendance/courses/${courseId}/export`, {
    params: { format },
    responseType: 'blob',
  });

  const blob = new Blob([response.data], { type: response.headers['content-type'] });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filenameFromDisposition(
    response.headers['content-disposition'],
    `${courseId}_attendance.${format === 'xlsx' ? 'xlsx' : format}`,
  );
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}
