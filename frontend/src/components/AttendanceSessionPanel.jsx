import { useCallback, useEffect, useState } from 'react';
import {
  Button, Form, Badge, Spinner, InputGroup, Row, Col,
} from 'react-bootstrap';
import { attendanceApi } from '../services/api';
import { showError, showSubmitSuccess } from '../utils/alerts';
import {
  REGISTRATION_EXAMPLE,
  formatRegistrationInput,
  validateRegistrationNumber,
} from '../utils/registration';
import SessionCountdown from './SessionCountdown';
import AttendanceTimeline from './AttendanceTimeline';

export default function AttendanceSessionPanel({ lecture, course, onSessionChange }) {
  const [session, setSession] = useState(null);
  const [records, setRecords] = useState([]);
  const [question, setQuestion] = useState('Look at the board and enter the PIN');
  const [loading, setLoading] = useState(false);
  const [assistReg, setAssistReg] = useState('');

  const loadRecords = async (sessionId) => {
    if (!sessionId) return;
    const { data } = await attendanceApi.sessionRecords(sessionId);
    setRecords(data);
  };

  const loadActiveSession = async () => {
    if (!lecture?.id) return;
    setLoading(true);
    try {
      const { data } = await attendanceApi.activeSession(lecture.id);
      if (data.active && data.session) {
        setSession(data.session);
        loadRecords(data.session.id);
        onSessionChange?.(true);
      } else {
        setSession(null);
        setRecords([]);
        onSessionChange?.(false);
      }
    } catch {
      setSession(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setSession(null);
    setRecords([]);
    if (lecture?.id) loadActiveSession();
  }, [lecture?.id]);

  useEffect(() => {
    if (!session?.id) return undefined;
    const interval = setInterval(() => loadRecords(session.id), 8000);
    return () => clearInterval(interval);
  }, [session?.id]);

  const handleSessionExpired = useCallback(() => {
    loadActiveSession();
  }, [lecture?.id]);

  const startSession = async () => {
    setLoading(true);
    try {
      const { data } = await attendanceApi.startSession(lecture.id, question);
      setSession(data);
      loadRecords(data.id);
      onSessionChange?.(true);
    } catch (e) {
      showError(e.response?.data?.message || 'Failed to start session');
    } finally {
      setLoading(false);
    }
  };

  const refreshPin = async () => {
    const { data } = await attendanceApi.refreshSession(session.id, question);
    setSession(data);
  };

  const endSession = async () => {
    await attendanceApi.endSession(session.id);
    setSession(null);
    setRecords([]);
    onSessionChange?.(false);
  };

  const sendPrompt = async () => {
    const promptText = prompt('Verification question:', 'What slide number is displayed?');
    const answer = prompt('Correct answer:', '12');
    if (!promptText || !answer) return;
    await attendanceApi.createPrompt(session.id, {
      prompt_text: promptText,
      correct_answer: answer,
    });
  };

  const assistCheckin = async () => {
    const validation = validateRegistrationNumber(assistReg);
    if (!validation.valid) {
      showError(validation.message);
      return;
    }
    try {
      const { data } = await attendanceApi.lecturerCheckin(session.id, validation.value);
      setAssistReg('');
      loadRecords(session.id);
      showSubmitSuccess(data.record?.student?.name);
    } catch (e) {
      showError(e.response?.data?.message || 'Check-in failed');
    }
  };

  if (!lecture) {
    return (
      <div className="glass-card p-5 text-center text-slate-400">
        Select a lecture above to run an attendance session.
      </div>
    );
  }

  return (
    <Row className="g-4">
      <Col lg={7}>
        <div className="glass-card p-4 mb-4">
          <div className="d-flex justify-content-between align-items-start mb-3">
            <div>
              <h4 className="fw-bold gradient-text mb-1">Attendance Session</h4>
              <p className="text-slate-400 small mb-0">{lecture.title}</p>
            </div>
            {session && <Badge bg="danger" className="badge-live">LIVE</Badge>}
          </div>

          <Form.Group className="mb-3">
            <Form.Control
              placeholder="instructions for students e.g. look at the board and enter the pin"
              aria-label="Instructions for students"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              disabled={!!session}
            />
          </Form.Group>

          {!session ? (
            <Button className="savs-btn-primary w-100" onClick={startSession} disabled={loading}>
              {loading ? <Spinner size="sm" /> : 'Start Attendance Session'}
            </Button>
          ) : (
            <>
              <div className="text-center py-4 mb-4 rounded-3 session-pin-panel">
                <Row className="g-4 align-items-center">
                  <Col md={4}>
                    <p className="text-slate-400 mb-1 text-uppercase small fw-bold">Code</p>
                    <div className="session-meta-value">{session.challenge_code}</div>
                  </Col>
                  <Col md={4}>
                    <p className="text-slate-400 mb-1 text-uppercase small fw-bold">Token</p>
                    <div className="pin-display session-pin-compact">{session.session_pin}</div>
                  </Col>
                  <Col md={4}>
                    <SessionCountdown
                      expiresAt={session.expires_at}
                      onExpired={handleSessionExpired}
                    />
                  </Col>
                </Row>
                <Badge bg="secondary" className="mt-3 me-2">{course?.code || session.course_code}</Badge>
                <Badge bg="info">{session.lecturer_name}</Badge>
                <p className="mt-3 text-slate-300">{session.challenge_question}</p>
                <p className="text-slate-400 small mb-0">
                  Students enter: registration number, {course?.code || session.course_code}, and this PIN.
                </p>
              </div>
              <div className="d-flex flex-wrap gap-2">
                <Button variant="outline-light" onClick={refreshPin}>New PIN</Button>
                <Button className="savs-btn-coral" onClick={sendPrompt}>Send Verification</Button>
                <Button variant="outline-danger" onClick={endSession}>End Session</Button>
              </div>
            </>
          )}
        </div>

        {session && (
          <div className="glass-card p-4">
            <h5 className="fw-bold mb-3">Assisted Check-In</h5>
            <p className="text-slate-400 small">
              For students without a device: enter their registration number after
              confirming they are physically present.
            </p>
            <InputGroup>
              <Form.Control
                placeholder={REGISTRATION_EXAMPLE.toLowerCase()}
                aria-label="Registration number"
                value={assistReg}
                onChange={(e) => setAssistReg(formatRegistrationInput(e.target.value))}
                className="big-input lowercase-placeholder"
              />
              <Button className="savs-btn-primary" onClick={assistCheckin}>Mark Present</Button>
            </InputGroup>
          </div>
        )}
      </Col>

      <Col lg={5}>
        <div className="glass-card p-4">
          <h5 className="fw-bold mb-3">
            Attendance Records
            {session && <Badge bg="success" className="ms-2">{records.length}</Badge>}
          </h5>
          {!session ? (
            <p className="text-slate-400">Start a session to see check-ins.</p>
          ) : records.length === 0 ? (
            <p className="text-slate-400">Waiting for students to check in.</p>
          ) : (
            records.map((record) => (
              <div key={record.id} className="attendance-record-card mb-3">
                <div className="d-flex justify-content-between align-items-start mb-2">
                  <div>
                    <strong>{record.student.registration_number}</strong>
                    <div>{record.student.name}</div>
                    <Badge bg="secondary" className="mt-1">{record.check_in_method}</Badge>
                  </div>
                  <Badge bg={
                    record.status === 'present' ? 'success'
                      : record.status === 'flagged' ? 'danger' : 'warning'
                  }
                  >
                    {record.status}
                  </Badge>
                </div>
                <AttendanceTimeline timeline={record.timeline} status={record.status} />
              </div>
            ))
          )}
        </div>
      </Col>
    </Row>
  );
}
