import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Container, Row, Col, Button, Badge, Spinner } from 'react-bootstrap';
import { attendanceApi } from '../services/api';
import { requireAuth } from '../utils/auth';

export default function Reports() {
  const navigate = useNavigate();
  const [stats, setStats] = useState(null);
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    try {
      const [statsRes, alertsRes] = await Promise.all([
        attendanceApi.stats(),
        attendanceApi.fraudAlerts({ grouped: true }),
      ]);
      setStats(statsRes.data);
      setAlerts(alertsRes.data);
    } catch {
      navigate('/lecturer/login');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    requireAuth(navigate).then((user) => {
      if (!active || !user) {
        setLoading(false);
        return;
      }
      load();
    });
    return () => { active = false; };
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen d-flex align-items-center justify-content-center">
        <Spinner animation="border" variant="light" />
      </div>
    );
  }

  const statCards = [
    { label: 'attendance rate', value: `${stats?.attendance_rate ?? 0}%`, color: '#14b8a6' },
    { label: 'verification success', value: `${stats?.verification_success_rate ?? 0}%`, color: '#7c3aed' },
    { label: 'fraud alerts', value: stats?.fraud_alerts ?? 0, color: '#f97316' },
    { label: 'avg participation', value: stats?.average_class_participation ?? 0, color: '#22c55e' },
    { label: 'sessions', value: stats?.total_sessions ?? 0, color: '#38bdf8' },
    { label: 'check-ins', value: stats?.total_check_ins ?? 0, color: '#a78bfa' },
  ];

  return (
    <div className="min-h-screen pb-5">
      <Container className="py-4">
        <div className="d-flex flex-wrap align-items-center gap-3 mb-4">
          <Button as={Link} to="/lecturer/dashboard" variant="outline-light" size="sm">← dashboard</Button>
          <h2 className="fw-bold gradient-text mb-0">reports &amp; analytics</h2>
        </div>
        <Row className="g-3 mb-5">
          {statCards.map((s) => (
            <Col xs={6} md={4} lg={2} key={s.label}>
              <div className="glass-card p-3 text-center analytics-metric-card h-100">
                <div className="fs-2 fw-bold" style={{ color: s.color }}>{s.value}</div>
                <small className="text-slate-400 text-capitalize">{s.label}</small>
              </div>
            </Col>
          ))}
        </Row>

        <Row className="g-2 mb-5">
          <Col xs={6} md={3}>
            <Badge bg="success" className="w-100 py-2">{stats?.present_count ?? 0} present</Badge>
          </Col>
          <Col xs={6} md={3}>
            <Badge bg="warning" className="w-100 py-2 text-dark">{stats?.partial_count ?? 0} partial</Badge>
          </Col>
          <Col xs={6} md={3}>
            <Badge bg="danger" className="w-100 py-2">{stats?.flagged_count ?? 0} flagged</Badge>
          </Col>
          <Col xs={6} md={3}>
            <Badge bg="secondary" className="w-100 py-2">{stats?.enrolled_students ?? 0} enrolled</Badge>
          </Col>
        </Row>

        <h4 className="fw-bold mb-3">fraud alerts</h4>
        {alerts.length === 0 ? (
          <div className="glass-card p-4 text-slate-400">no open fraud alerts.</div>
        ) : (
          alerts.map((alert) => (
            <div key={`${alert.alert_type}-${alert.session_id}-${alert.id}`} className="fraud-alert-card mb-3">
              <div className="d-flex justify-content-between align-items-start gap-3">
                <div>
                  <div className="d-flex align-items-center gap-2 mb-2">
                    <span className="fraud-alert-icon">⚠</span>
                    <strong>{alert.alert_label}</strong>
                    <Badge bg={alert.severity === 'high' ? 'danger' : 'warning'}>{alert.severity}</Badge>
                  </div>
                  <div className="fraud-alert-students mb-2">
                    {(alert.students?.length ? alert.students : [{
                      registration_number: alert.registration_number,
                      name: alert.student_name,
                    }]).filter((student) => student.registration_number || student.name).map((student) => (
                      <span key={student.registration_number || student.name} className="fraud-alert-student-chip">
                        {student.registration_number}
                        {student.name ? ` · ${student.name}` : ''}
                      </span>
                    ))}
                  </div>
                  <p className="text-slate-400 small mb-1">{alert.description}</p>
                  <small className="text-slate-500">
                    {alert.course_code} · {alert.lecture_title}
                  </small>
                </div>
                <Button
                  size="sm"
                  variant="outline-success"
                  onClick={async () => {
                    await attendanceApi.resolveAlertGroup(alert.ids || [alert.id]);
                    load();
                  }}
                >
                  resolve
                </Button>
              </div>
            </div>
          ))
        )}
      </Container>
    </div>
  );
}
