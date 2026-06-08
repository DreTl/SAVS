import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Container, Row, Col, Button, Badge, Spinner, Modal, Form } from 'react-bootstrap';
import { courseApi } from '../services/api';
import { showError } from '../utils/alerts';
import { requireAuth, clearSession, getStoredUser } from '../utils/auth';
import PageShell from '../components/PageShell';

export default function LecturerDashboard() {
  const navigate = useNavigate();
  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [newCourse, setNewCourse] = useState({ code: '', name: '' });
  const [saving, setSaving] = useState(false);
  const [user, setUser] = useState(getStoredUser());

  const load = async () => {
    try {
      const { data } = await courseApi.list();
      setCourses(data);
    } catch {
      clearSession();
      navigate('/lecturer/login');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    requireAuth(navigate).then((sessionUser) => {
      if (!active) return;
      if (sessionUser) {
        setUser(sessionUser);
        load();
      } else {
        setLoading(false);
      }
    });
    return () => { active = false; };
  }, []);

  const handleAddCourse = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await courseApi.create({
        code: newCourse.code.trim().toUpperCase(),
        name: newCourse.name.trim(),
      });
      setShowModal(false);
      setNewCourse({ code: '', name: '' });
      load();
    } catch (err) {
      showError(err.response?.data?.message || 'Failed to add course');
    } finally {
      setSaving(false);
    }
  };

  const logout = () => {
    clearSession();
    navigate('/');
  };

  if (loading) {
    return (
      <PageShell watermark className="min-h-screen d-flex align-items-center justify-content-center">
        <Spinner animation="border" variant="light" />
      </PageShell>
    );
  }

  return (
    <PageShell watermark className="min-h-screen pb-5">
      <Container className="py-4">
        <Row className="mb-4 align-items-center">
          <Col>
            <h2 className="fw-bold">Welcome, {user.full_name || user.username}</h2>
            <p className="text-slate-400 mb-0">
              One account — add all your courses here. Open a course to manage its lectures and attendance.
            </p>
          </Col>
          <Col xs="auto" className="d-flex flex-wrap gap-2 justify-content-end">
            <Button as={Link} to="/lecturer/reports" variant="outline-light" size="sm">
              Reports
            </Button>
            <Button variant="outline-danger" size="sm" onClick={logout}>Logout</Button>
            <Button className="savs-btn-primary" onClick={() => setShowModal(true)}>
              Add Course
            </Button>
          </Col>
        </Row>

        {courses.length === 0 ? (
          <div className="glass-card p-5 text-center">
            <h5 className="fw-bold mb-2">No courses yet</h5>
            <p className="text-slate-400 mb-4">
              Add your first course to start registering lectures and taking attendance.
            </p>
            <Button className="savs-btn-primary" onClick={() => setShowModal(true)}>
              Add Your First Course
            </Button>
          </div>
        ) : (
          <Row className="g-4">
            {courses.map((c) => (
              <Col md={6} lg={4} key={c.id}>
                <div
                  className="glass-card p-4 h-100"
                  role="button"
                  onClick={() => navigate(`/lecturer/courses/${c.id}`)}
                  style={{ cursor: 'pointer' }}
                >
                  <div className="d-flex justify-content-between align-items-start mb-2">
                    <Badge bg="info">{c.code}</Badge>
                    <div className="d-flex gap-2">
                      <Badge bg="secondary">{c.student_count ?? 0} students</Badge>
                      <Badge bg="secondary">{c.lecture_count ?? 0} lectures</Badge>
                    </div>
                  </div>
                  <h5 className="fw-bold mb-2">{c.name}</h5>
                  <p className="text-slate-400 small mb-3">
                    students · attendance · reports
                  </p>
                  <Button variant="outline-light" size="sm" className="w-100">
                    Open Course
                  </Button>
                </div>
              </Col>
            ))}
          </Row>
        )}
      </Container>

      <Modal show={showModal} onHide={() => setShowModal(false)} centered contentClassName="bg-dark text-light border border-secondary">
        <Modal.Header closeButton closeVariant="white">
          <Modal.Title>Add Course</Modal.Title>
        </Modal.Header>
        <Form onSubmit={handleAddCourse}>
          <Modal.Body>
            <Form.Group className="mb-3">
              <Form.Control
                placeholder="course code e.g. cs101"
                aria-label="Course code"
                value={newCourse.code}
                onChange={(e) => setNewCourse({ ...newCourse, code: e.target.value })}
                required
              />
            </Form.Group>
            <Form.Group>
              <Form.Control
                placeholder="course name e.g. introduction to computing"
                aria-label="Course name"
                value={newCourse.name}
                onChange={(e) => setNewCourse({ ...newCourse, name: e.target.value })}
                required
              />
            </Form.Group>
          </Modal.Body>
          <Modal.Footer>
            <Button variant="outline-light" onClick={() => setShowModal(false)}>Cancel</Button>
            <Button type="submit" className="savs-btn-primary" disabled={saving}>
              {saving ? <Spinner size="sm" /> : 'Save Course'}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>
    </PageShell>
  );
}
