import { useEffect, useRef, useState } from 'react';
import {
  Button, Form, ListGroup, Modal, Spinner, Badge,
} from 'react-bootstrap';
import { courseApi, studentApi } from '../services/api';
import { showError } from '../utils/alerts';
import {
  REGISTRATION_EXAMPLE,
  formatRegistrationInput,
  validateRegistrationNumber,
} from '../utils/registration';

export default function CourseStudentsPanel({ courseId, courseCode }) {
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState(null);
  const [editingStudent, setEditingStudent] = useState(null);
  const fileInputRef = useRef(null);
  const [form, setForm] = useState({
    registration_number: '',
    name: '',
    department: '',
    phone_number: '',
  });

  const emptyForm = {
    registration_number: '',
    name: '',
    department: '',
    phone_number: '',
  };

  const load = async () => {
    setLoading(true);
    try {
      const { data } = await courseApi.students(courseId);
      setStudents(data);
    } catch (err) {
      showError(err.response?.data?.message || 'failed to load enrolled students');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [courseId]);

  const handleAddStudent = async (e) => {
    e.preventDefault();
    const validation = validateRegistrationNumber(form.registration_number);
    if (!validation.valid) {
      showError(validation.message);
      return;
    }
    if (!form.name.trim()) {
      showError('student name is required');
      return;
    }

    setSaving(true);
    try {
      await courseApi.enrollStudent(courseId, {
        registration_number: validation.value,
        name: form.name.trim(),
        department: form.department.trim(),
        phone_number: form.phone_number.trim(),
      });
      setShowAddModal(false);
      setForm(emptyForm);
      load();
    } catch (err) {
      showError(err.response?.data?.message || 'failed to add student');
    } finally {
      setSaving(false);
    }
  };

  const openEditModal = (student) => {
    setEditingStudent(student);
    setForm({
      registration_number: student.registration_number,
      name: student.name,
      department: student.department || '',
      phone_number: student.phone_number || '',
    });
    setShowEditModal(true);
  };

  const handleEditStudent = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) {
      showError('student name is required');
      return;
    }

    setSaving(true);
    try {
      await studentApi.update(editingStudent.id, {
        name: form.name.trim(),
        department: form.department.trim(),
        phone_number: form.phone_number.trim(),
      });
      setShowEditModal(false);
      setEditingStudent(null);
      setForm(emptyForm);
      load();
    } catch (err) {
      showError(err.response?.data?.message || 'failed to update student');
    } finally {
      setSaving(false);
    }
  };

  const handleRemove = async (student) => {
    if (!window.confirm(`remove ${student.name} from ${courseCode}?`)) return;
    try {
      await courseApi.unenrollStudent(courseId, student.id);
      load();
    } catch (err) {
      showError(err.response?.data?.message || 'failed to remove student');
    }
  };

  const handleImport = async (e) => {
    e.preventDefault();
    const file = fileInputRef.current?.files?.[0];
    if (!file) {
      showError('choose a csv file to import');
      return;
    }

    setImporting(true);
    try {
      const { data } = await courseApi.importEnrollments(courseId, file);
      setImportResult(data);
      load();
    } catch (err) {
      showError(err.response?.data?.message || 'csv import failed');
    } finally {
      setImporting(false);
    }
  };

  if (loading) {
    return (
      <div className="glass-card p-5 text-center">
        <Spinner animation="border" variant="light" />
      </div>
    );
  }

  return (
    <>
      <div className="glass-card p-4">
        <div className="d-flex flex-wrap justify-content-between align-items-start gap-3 mb-4">
          <div>
            <h4 className="fw-bold mb-1">students</h4>
            <p className="text-slate-400 small mb-0">
              only students listed here can check in to {courseCode} sessions.
            </p>
          </div>
          <div className="d-flex flex-wrap gap-2">
            <Button className="savs-btn-primary" onClick={() => { setForm(emptyForm); setShowAddModal(true); }}>
              add student
            </Button>
            <Button variant="outline-light" onClick={() => { setImportResult(null); setShowImportModal(true); }}>
              import csv
            </Button>
          </div>
        </div>

        {students.length === 0 ? (
          <div className="text-center text-slate-400 py-4">
            no students enrolled yet. add students manually or import a csv roster.
          </div>
        ) : (
          <ListGroup variant="flush">
            {students.map((student) => (
              <ListGroup.Item
                key={student.id}
                className="bg-transparent text-light border-secondary student-row py-3"
              >
                <div className="d-flex flex-wrap justify-content-between align-items-center gap-3">
                  <div className="student-row-main">
                    <code className="student-reg">{student.registration_number}</code>
                    <span className="student-name">{student.name}</span>
                    {student.department && (
                      <Badge bg="secondary" className="ms-2">{student.department}</Badge>
                    )}
                  </div>
                  <div className="d-flex gap-2">
                    <Button size="sm" variant="outline-light" onClick={() => openEditModal(student)}>
                      edit student
                    </Button>
                    <Button size="sm" variant="outline-danger" onClick={() => handleRemove(student)}>
                      remove student
                    </Button>
                  </div>
                </div>
              </ListGroup.Item>
            ))}
          </ListGroup>
        )}
      </div>

      <Modal show={showAddModal} onHide={() => setShowAddModal(false)} centered contentClassName="bg-dark text-light border border-secondary">
        <Modal.Header closeButton closeVariant="white">
          <Modal.Title>add student to {courseCode}</Modal.Title>
        </Modal.Header>
        <Form onSubmit={handleAddStudent}>
          <Modal.Body>
            <Form.Group className="mb-3">
              <Form.Control
                placeholder={REGISTRATION_EXAMPLE.toLowerCase()}
                aria-label="Registration number"
                value={form.registration_number}
                onChange={(e) => setForm({
                  ...form,
                  registration_number: formatRegistrationInput(e.target.value),
                })}
                required
              />
            </Form.Group>
            <Form.Group className="mb-3">
              <Form.Control
                placeholder="full name e.g. john doe"
                aria-label="Full name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
              />
            </Form.Group>
            <Form.Group className="mb-3">
              <Form.Control
                placeholder="department (optional)"
                aria-label="Department"
                value={form.department}
                onChange={(e) => setForm({ ...form, department: e.target.value })}
              />
            </Form.Group>
            <Form.Group>
              <Form.Control
                placeholder="phone number (optional)"
                aria-label="Phone number"
                value={form.phone_number}
                onChange={(e) => setForm({ ...form, phone_number: e.target.value })}
              />
            </Form.Group>
          </Modal.Body>
          <Modal.Footer>
            <Button variant="outline-light" onClick={() => setShowAddModal(false)}>cancel</Button>
            <Button type="submit" className="savs-btn-primary" disabled={saving}>
              {saving ? <Spinner size="sm" /> : 'add & enroll'}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>

      <Modal show={showEditModal} onHide={() => setShowEditModal(false)} centered contentClassName="bg-dark text-light border border-secondary">
        <Modal.Header closeButton closeVariant="white">
          <Modal.Title>edit student</Modal.Title>
        </Modal.Header>
        <Form onSubmit={handleEditStudent}>
          <Modal.Body>
            <Form.Group className="mb-3">
              <Form.Control
                value={form.registration_number}
                disabled
                aria-label="Registration number"
              />
            </Form.Group>
            <Form.Group className="mb-3">
              <Form.Control
                placeholder="full name"
                aria-label="Full name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
              />
            </Form.Group>
            <Form.Group className="mb-3">
              <Form.Control
                placeholder="department"
                aria-label="Department"
                value={form.department}
                onChange={(e) => setForm({ ...form, department: e.target.value })}
              />
            </Form.Group>
            <Form.Group>
              <Form.Control
                placeholder="phone number"
                aria-label="Phone number"
                value={form.phone_number}
                onChange={(e) => setForm({ ...form, phone_number: e.target.value })}
              />
            </Form.Group>
          </Modal.Body>
          <Modal.Footer>
            <Button variant="outline-light" onClick={() => setShowEditModal(false)}>cancel</Button>
            <Button type="submit" className="savs-btn-primary" disabled={saving}>
              {saving ? <Spinner size="sm" /> : 'save changes'}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>

      <Modal show={showImportModal} onHide={() => setShowImportModal(false)} centered contentClassName="bg-dark text-light border border-secondary">
        <Modal.Header closeButton closeVariant="white">
          <Modal.Title>import csv roster</Modal.Title>
        </Modal.Header>
        <Form onSubmit={handleImport}>
          <Modal.Body>
            <p className="text-slate-400 small">
              upload a csv with columns <code>registration_number</code> and <code>full_name</code>.
              missing students are created and enrolled automatically.
            </p>
            <pre className="csv-example mb-3">
{`registration_number,full_name
BCS/20241/0006/DT,John Doe
BCS/20241/0007/DF,Jane Smith`}
            </pre>
            <Form.Control type="file" accept=".csv,text/csv" ref={fileInputRef} />
            {importResult && (
              <div className="import-result mt-4">
                <p className="mb-2 fw-bold">import summary</p>
                <ul className="small text-slate-300 mb-0">
                  <li>{importResult.created} new students created</li>
                  <li>{importResult.enrolled} students enrolled</li>
                  <li>{importResult.already_enrolled} duplicates skipped</li>
                  {importResult.errors?.length > 0 && (
                    <li className="text-warning">{importResult.errors.length} rows failed</li>
                  )}
                </ul>
              </div>
            )}
          </Modal.Body>
          <Modal.Footer>
            <Button variant="outline-light" onClick={() => setShowImportModal(false)}>close</Button>
            <Button type="submit" className="savs-btn-primary" disabled={importing}>
              {importing ? <Spinner size="sm" /> : 'import csv'}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>
    </>
  );
}
