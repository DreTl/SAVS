import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Container, Form, Button, Badge, Spinner, Alert } from 'react-bootstrap';
import { attendanceApi } from '../services/api';
import { showSubmitSuccess, showError } from '../utils/alerts';
import {
  REGISTRATION_EXAMPLE,
  formatRegistrationInput,
  validateRegistrationNumber,
} from '../utils/registration';
import PageShell from '../components/PageShell';

export default function StudentCheckIn() {
  const [activeSessions, setActiveSessions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [regNumber, setRegNumber] = useState('');
  const [courseCode, setCourseCode] = useState('');
  const [sessionPin, setSessionPin] = useState('');
  const [regError, setRegError] = useState('');

  useEffect(() => {
    attendanceApi.activeSessions()
      .then(({ data }) => {
        setActiveSessions(data);
        if (data.length === 1) setCourseCode(data[0].course_code);
      })
      .catch(() => {});
  }, []);

  const handleQuickCheckin = async (e) => {
    e.preventDefault();
    const validation = validateRegistrationNumber(regNumber);
    if (!validation.valid) {
      setRegError(validation.message);
      return;
    }
    setRegError('');
    setLoading(true);
    try {
      const { data } = await attendanceApi.quickCheckin({
        registration_number: validation.value,
        course_code: courseCode.trim(),
        session_pin: sessionPin.trim(),
        method: 'web',
        device_fingerprint: `web-${navigator.userAgent.slice(0, 40)}`,
      });
      showSubmitSuccess(data.record?.student?.name);
      setSessionPin('');
    } catch (e) {
      showError(e.response?.data?.message || 'Check-in failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <PageShell watermark className="min-h-screen pb-5">
      <Container className="py-4" style={{ maxWidth: 520 }}>
        <div className="text-end mb-3">
          <Link to="/" className="text-slate-400 text-decoration-none small">back to home</Link>
        </div>
        <div className="text-center mb-4">
          <h2 className="fw-bold">Check In Now</h2>
          <p className="text-slate-400">
            Enter your registration number, course code, and session pin.
          </p>
        </div>

        {activeSessions.length > 0 && (
          <Alert variant="success" className="glass-card border-success mb-4">
            <strong>Live sessions:</strong>
            <ul className="mb-0 mt-2">
              {activeSessions.map((s, i) => (
                <li key={i}>
                  <Badge bg="success" className="me-2 badge-live">LIVE</Badge>
                  <strong>{s.course_code}</strong> — {s.lecture_title} ({s.lecturer_name})
                </li>
              ))}
            </ul>
          </Alert>
        )}

        <Alert variant="info" className="glass-card border-info mb-4">
          <strong>No device available?</strong> Tell your registration number to your
          lecturer for assisted check-in during the session.
        </Alert>

        <div className="glass-card p-4">
          <Form onSubmit={handleQuickCheckin}>
            <Form.Group className="mb-3">
              <Form.Control
                className="big-input lowercase-placeholder"
                placeholder={REGISTRATION_EXAMPLE.toLowerCase()}
                aria-label="Registration number"
                value={regNumber}
                onChange={(e) => {
                  setRegNumber(formatRegistrationInput(e.target.value));
                  setRegError('');
                }}
                pattern="BCS/[0-9]{5}/[0-9]{4}/(DT|DF)"
                required
              />
              <Form.Text className="text-slate-400">
                format: bcs/xxxxx/xxxx/(dt/df)
              </Form.Text>
              {regError && <div className="text-danger small mt-1">{regError}</div>}
            </Form.Group>

            <Form.Group className="mb-3">
              {activeSessions.length > 0 ? (
                <Form.Select
                  className="big-input lowercase-placeholder"
                  aria-label="Course code"
                  value={courseCode}
                  onChange={(e) => setCourseCode(e.target.value)}
                  required
                >
                  <option value="">select course</option>
                  {activeSessions.map((s, i) => (
                    <option key={i} value={s.course_code}>
                      {s.course_code.toLowerCase()} — {s.lecture_title.toLowerCase()}
                    </option>
                  ))}
                </Form.Select>
              ) : (
                <Form.Control
                  className="big-input lowercase-placeholder"
                  placeholder="course code e.g. cs101"
                  aria-label="Course code"
                  value={courseCode}
                  onChange={(e) => setCourseCode(e.target.value.toUpperCase())}
                  required
                />
              )}
            </Form.Group>

            <Form.Group className="mb-4">
              <Form.Control
                className="big-input lowercase-placeholder"
                placeholder="session pin e.g. 4829"
                aria-label="Session PIN"
                maxLength={4}
                inputMode="numeric"
                value={sessionPin}
                onChange={(e) => setSessionPin(e.target.value.replace(/\D/g, ''))}
                required
              />
            </Form.Group>

            <Button type="submit" className="savs-btn-primary w-100 py-3" disabled={loading}>
              {loading ? <Spinner size="sm" /> : 'Submit Attendance'}
            </Button>
          </Form>
        </div>
      </Container>
    </PageShell>
  );
}
