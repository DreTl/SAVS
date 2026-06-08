import { BrowserRouter, Routes, Route } from 'react-router-dom';
import AppProviders from './AppProviders';
import Home from './pages/Home';
import LecturerLogin from './pages/LecturerLogin';
import LecturerRegister from './pages/LecturerRegister';
import LecturerDashboard from './pages/LecturerDashboard';
import CourseDetail from './pages/CourseDetail';
import SessionControl from './pages/SessionControl';
import StudentCheckIn from './pages/StudentCheckIn';
import Reports from './pages/Reports';

export default function App() {
  return (
    <AppProviders>
      <BrowserRouter>
        <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/checkin" element={<StudentCheckIn />} />
        <Route path="/lecturer/login" element={<LecturerLogin />} />
        <Route path="/lecturer/register" element={<LecturerRegister />} />
        <Route path="/lecturer/dashboard" element={<LecturerDashboard />} />
        <Route path="/lecturer/courses/:courseId" element={<CourseDetail />} />
        <Route path="/lecturer/courses/:courseId/lectures/:lectureId/session" element={<SessionControl />} />
        <Route path="/lecturer/session/:lectureId" element={<SessionControl />} />
        <Route path="/lecturer/reports" element={<Reports />} />
        </Routes>
      </BrowserRouter>
    </AppProviders>
  );
}
