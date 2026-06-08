import { useEffect, useState } from 'react';
import { Badge, Button, Spinner } from 'react-bootstrap';
import { attendanceApi } from '../services/api';
import { showError } from '../utils/alerts';

const ALERT_ICONS = {
  shared_device: '⚠',
  simultaneous: '⚠',
  failed_verification: '⚠',
};

export default function FraudAlertsPanel({ courseId }) {
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const { data } = await attendanceApi.fraudAlerts({
        courseId,
        grouped: true,
      });
      setAlerts(data);
    } catch (err) {
      showError(err.response?.data?.message || 'Failed to load fraud alerts');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    const interval = setInterval(load, 15000);
    return () => clearInterval(interval);
  }, [courseId]);

  const resolveGroup = async (alert) => {
    try {
      await attendanceApi.resolveAlertGroup(alert.ids || [alert.id]);
      load();
    } catch (err) {
      showError(err.response?.data?.message || 'Failed to resolve alert');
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
    <div className="glass-card p-4">
      <div className="d-flex justify-content-between align-items-start mb-4">
        <div>
          <h4 className="fw-bold mb-1">Fraud Alerts</h4>
          <p className="text-slate-400 small mb-0">
            Suspicious activity detected during attendance sessions.
          </p>
        </div>
        <Button variant="outline-light" size="sm" onClick={load}>Refresh</Button>
      </div>

      {alerts.length === 0 ? (
        <div className="text-center text-slate-400 py-4">
          No open fraud alerts. The system monitors shared devices, failed verification, and simultaneous submissions.
        </div>
      ) : (
        alerts.map((alert) => (
          <div key={`${alert.alert_type}-${alert.session_id}-${alert.id}`} className="fraud-alert-card mb-3">
            <div className="d-flex justify-content-between align-items-start gap-3">
              <div>
                <div className="d-flex align-items-center gap-2 mb-2">
                  <span className="fraud-alert-icon">{ALERT_ICONS[alert.alert_type] || '⚠'}</span>
                  <strong>{alert.alert_label}</strong>
                  <Badge bg={alert.severity === 'high' ? 'danger' : 'warning'}>
                    {alert.severity}
                  </Badge>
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
              <Button size="sm" variant="outline-success" onClick={() => resolveGroup(alert)}>
                Resolve
              </Button>
            </div>
          </div>
        ))
      )}
    </div>
  );
}
