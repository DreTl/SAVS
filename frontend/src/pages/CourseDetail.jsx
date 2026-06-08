import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Container, Button, Badge, Spinner, ListGroup, Modal, Form, Row, Col, Nav, Tab,
} from 'react-bootstrap';
import { courseApi } from '../services/api';
import { showError } from '../utils/alerts';
import { requireAuth } from '../utils/auth';
import AttendanceSessionPanel from '../components/AttendanceSessionPanel';
import CourseStudentsPanel from '../components/CourseStudentsPanel';
import CourseReportsPanel from '../components/CourseReportsPanel';
import PageShell from '../components/PageShell';

export default function CourseDetail() {
  const { courseId } = useParams();
  const navigate = useNavigate();
  const [course, setCourse] = useState(null);
  const [lectures, setLectures] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('students');
  const [selectedLecture, setSelectedLecture] = useState(null);

  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [lectureTitle, setLectureTitle] = useState('');
  const [editingLecture, setEditingLecture] = useState(null);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
      const [courseRes, lecturesRes] = await Promise.all([
        courseApi.get(courseId),
        courseApi.lectures(courseId),
      ]);
      setCourse(courseRes.data);
      setLectures(lecturesRes.data);
      if (selectedLecture) {
        const updated = lecturesRes.data.find((l) => l.id === selectedLecture.id);
        setSelectedLecture(updated || null);
      }
    } catch {
      navigate('/lecturer/dashboard');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    requireAuth(navigate).then((user) => {
      if (!active || !user) return;
      load();
    });
    return () => { active = false; };
  }, [courseId]);

  const handleAddLecture = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await courseApi.createLecture(courseId, { title: lectureTitle.trim() });
      setShowAddModal(false);
      setLectureTitle('');
      load();
    } catch (err) {
      showError(err.response?.data?.message || 'Failed to add lecture');
    } finally {
      setSaving(false);
    }
  };

  const handleEditLecture = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await courseApi.updateLecture(courseId, editingLecture.id, { title: lectureTitle.trim() });
      setShowEditModal(false);
      setEditingLecture(null);
      setLectureTitle('');
      load();
    } catch (err) {
      showError(err.response?.data?.message || 'Failed to update lecture');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteLecture = async (lecture) => {
    if (!window.confirm(`Delete "${lecture.title}"?`)) return;
    try {
      await courseApi.deleteLecture(courseId, lecture.id);
      if (selectedLecture?.id === lecture.id) setSelectedLecture(null);
      load();
    } catch (err) {
      showError(err.response?.data?.message || 'Failed to delete lecture');
    }
  };

  const openEditModal = (lecture) => {
    setEditingLecture(lecture);
    setLectureTitle(lecture.title);
    setShowEditModal(true);
  };

  const runSessionFor = (lecture) => {
    setSelectedLecture(lecture);
    setActiveTab('attendance');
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
            <Button variant="outline-light" size="sm" className="mb-3" onClick={() => navigate('/lecturer/dashboard')}>
              All Courses
            </Button>
            <Badge bg="info" className="mb-2">{course?.code}</Badge>
            <h2 className="fw-bold mb-1">{course?.name}</h2>
            <p className="text-slate-400 mb-0">
              students · attendance · reports
            </p>
            <div className="course-nav-tree small text-slate-500 mt-2">
              courses → {course?.code} → students / attendance / reports
            </div>
          </Col>
        </Row>

        <Tab.Container activeKey={activeTab} onSelect={(k) => setActiveTab(k)}>
          <Nav variant="tabs" className="mb-4 border-secondary">
            <Nav.Item>
              <Nav.Link eventKey="students" className="text-light">Students</Nav.Link>
            </Nav.Item>
            <Nav.Item>
              <Nav.Link eventKey="attendance" className="text-light">Attendance</Nav.Link>
            </Nav.Item>
            <Nav.Item>
              <Nav.Link eventKey="reports" className="text-light">Reports</Nav.Link>
            </Nav.Item>
          </Nav>

          <Tab.Content>
            <Tab.Pane eventKey="students">
              <CourseStudentsPanel courseId={courseId} courseCode={course?.code} />
            </Tab.Pane>

            <Tab.Pane eventKey="attendance">
              <Row className="mb-3 align-items-center">
                <Col>
                  <h4 className="fw-bold mb-0">lectures</h4>
                  <p className="text-slate-400 small mb-0">manage lectures and run live attendance sessions.</p>
                </Col>
                <Col xs="auto">
                  <Button className="savs-btn-primary" onClick={() => setShowAddModal(true)}>
                    add lecture
                  </Button>
                </Col>
              </Row>

              {lectures.length === 0 ? (
                <div className="glass-card p-4 text-center text-slate-400 mb-4">
                  no lectures yet. add a lecture, then start an attendance session below.
                </div>
              ) : (
                <ListGroup variant="flush" className="mb-4">
                  {lectures.map((l) => (
                    <ListGroup.Item
                      key={l.id}
                      className="glass-card mb-3 border-0 text-light"
                    >
                      <Row className="align-items-center">
                        <Col>
                          <h5 className="mb-1">{l.title}</h5>
                          <small className="text-slate-400">
                            {new Date(l.start_time).toLocaleString()}
                          </small>
                          {l.has_active_session && (
                            <Badge bg="danger" className="ms-2 badge-live">LIVE</Badge>
                          )}
                        </Col>
                        <Col xs="auto" className="d-flex flex-wrap gap-2 justify-content-end">
                          <Button size="sm" className="savs-btn-primary" onClick={() => runSessionFor(l)}>
                            run session
                          </Button>
                          <Button size="sm" variant="outline-light" onClick={() => openEditModal(l)}>
                            edit
                          </Button>
                          <Button size="sm" variant="outline-danger" onClick={() => handleDeleteLecture(l)}>
                            delete
                          </Button>
                        </Col>
                      </Row>
                    </ListGroup.Item>
                  ))}
                </ListGroup>
              )}

              {lectures.length > 0 && (
                <Form.Group className="mb-4">
                  <Form.Select
                    aria-label="Select lecture"
                    value={selectedLecture?.id || ''}
                    onChange={(e) => {
                      const lec = lectures.find((l) => l.id === Number(e.target.value));
                      setSelectedLecture(lec || null);
                    }}
                  >
                    <option value="">select lecture for session</option>
                    {lectures.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.title}{l.has_active_session ? ' (LIVE)' : ''}
                      </option>
                    ))}
                  </Form.Select>
                </Form.Group>
              )}

              <AttendanceSessionPanel
                lecture={selectedLecture}
                course={course}
                onSessionChange={() => load()}
              />
            </Tab.Pane>

            <Tab.Pane eventKey="reports">
              <CourseReportsPanel courseId={Number(courseId)} courseCode={course?.code} />
            </Tab.Pane>
          </Tab.Content>
        </Tab.Container>
      </Container>

      <Modal show={showAddModal} onHide={() => setShowAddModal(false)} centered contentClassName="bg-dark text-light border border-secondary">
        <Modal.Header closeButton closeVariant="white">
          <Modal.Title>Add Lecture</Modal.Title>
        </Modal.Header>
        <Form onSubmit={handleAddLecture}>
          <Modal.Body>
            <Form.Group>
              <Form.Control
                placeholder="lecture title e.g. week 3 — database fundamentals"
                aria-label="Lecture title"
                value={lectureTitle}
                onChange={(e) => setLectureTitle(e.target.value)}
                required
              />
            </Form.Group>
          </Modal.Body>
          <Modal.Footer>
            <Button variant="outline-light" onClick={() => setShowAddModal(false)}>Cancel</Button>
            <Button type="submit" className="savs-btn-primary" disabled={saving}>
              {saving ? <Spinner size="sm" /> : 'Save Lecture'}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>

      <Modal show={showEditModal} onHide={() => setShowEditModal(false)} centered contentClassName="bg-dark text-light border border-secondary">
        <Modal.Header closeButton closeVariant="white">
          <Modal.Title>Edit Lecture</Modal.Title>
        </Modal.Header>
        <Form onSubmit={handleEditLecture}>
          <Modal.Body>
            <Form.Group>
              <Form.Control
                placeholder="lecture title"
                aria-label="Lecture title"
                value={lectureTitle}
                onChange={(e) => setLectureTitle(e.target.value)}
                required
              />
            </Form.Group>
          </Modal.Body>
          <Modal.Footer>
            <Button variant="outline-light" onClick={() => setShowEditModal(false)}>Cancel</Button>
            <Button type="submit" className="savs-btn-primary" disabled={saving}>
              {saving ? <Spinner size="sm" /> : 'Save Changes'}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>
    </PageShell>
  );
}
