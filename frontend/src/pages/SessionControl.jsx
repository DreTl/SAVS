import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { Button, Badge, Container, Spinner } from 'react-bootstrap';
import AttendanceSessionPanel from '../components/AttendanceSessionPanel';
import { courseApi } from '../services/api';
import { requireAuth } from '../utils/auth';

export default function SessionControl() {
  const { lectureId, courseId } = useParams();
  const { state } = useLocation();
  const navigate = useNavigate();
  const [lecture, setLecture] = useState(state?.lecture || null);
  const [course, setCourse] = useState(state?.course || null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    requireAuth(navigate).then(async (user) => {
      if (!active || !user) {
        setLoading(false);
        return;
      }

      if (state?.lecture && state?.course) {
        setLecture(state.lecture);
        setCourse(state.course);
        setLoading(false);
        return;
      }

      if (!courseId || !lectureId) {
        navigate('/lecturer/dashboard');
        return;
      }

      try {
        const [courseRes, lectureRes] = await Promise.all([
          courseApi.get(courseId),
          courseApi.getLecture(courseId, lectureId),
        ]);
        if (!active) return;
        setCourse(courseRes.data);
        setLecture(lectureRes.data);
      } catch {
        navigate(`/lecturer/courses/${courseId}`);
      } finally {
        if (active) setLoading(false);
      }
    });

    return () => { active = false; };
  }, [courseId, lectureId, navigate, state?.course, state?.lecture]);

  if (loading) {
    return (
      <div className="min-h-screen d-flex align-items-center justify-content-center">
        <Spinner animation="border" variant="light" />
      </div>
    );
  }

  return (
    <div className="min-h-screen pb-5">
      <Container className="py-4">
        <div className="d-flex flex-wrap align-items-center gap-3 mb-4">
          <Button
            variant="outline-light"
            size="sm"
            onClick={() => navigate(courseId ? `/lecturer/courses/${courseId}` : '/lecturer/dashboard')}
          >
            back to {course?.code || 'course'}
          </Button>
          <span className="fw-bold">
            {course?.code && <span className="text-slate-400 me-2">{course.code}</span>}
            {lecture?.title || 'session control'}
          </span>
          <Badge bg="secondary" className="ms-auto">attendance</Badge>
        </div>
        <AttendanceSessionPanel lecture={lecture} course={course} />
      </Container>
    </div>
  );
}
