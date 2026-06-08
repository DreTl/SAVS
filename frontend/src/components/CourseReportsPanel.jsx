import { useEffect, useState } from 'react';
import { Badge, Button, Col, Row, Spinner } from 'react-bootstrap';
import { attendanceApi } from '../services/api';
import { showError } from '../utils/alerts';
import { downloadCourseExport } from '../utils/export';
import FraudAlertsPanel from './FraudAlertsPanel';

export default function CourseReportsPanel({ courseId, courseCode }) {
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const { data } = await attendanceApi.analytics(courseId);
      setAnalytics(data);
    } catch (err) {
      showError(err.response?.data?.message || 'failed to load analytics');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [courseId]);

  const handleExport = async (format) => {
    setExporting(format);
    try {
      await downloadCourseExport(courseId, format);
    } catch (err) {
      showError(err.message || 'export failed');
    } finally {
      setExporting('');
    }
  };

  if (loading) {
    return (
      <div className="glass-card p-5 text-center">
        <Spinner animation="border" variant="light" />
      </div>
    );
  }

  const metrics = [
    {
      label: 'attendance rate',
      value: `${analytics?.attendance_rate ?? 0}%`,
      hint: 'enrolled students marked present',
      color: '#14b8a6',
    },
    {
      label: 'verification success rate',
      value: `${analytics?.verification_success_rate ?? 0}%`,
      hint: 'check-ins verified successfully',
      color: '#7c3aed',
    },
    {
      label: 'fraud alerts',
      value: analytics?.fraud_alerts ?? 0,
      hint: 'open alerts for this course',
      color: '#f97316',
    },
    {
      label: 'avg class participation',
      value: analytics?.average_class_participation ?? 0,
      hint: 'check-ins per session',
      color: '#22c55e',
    },
  ];

  return (
    <>
      <div className="glass-card p-4 mb-4">
        <div className="d-flex flex-wrap justify-content-between align-items-start gap-3 mb-4">
          <div>
            <h4 className="fw-bold mb-1">attendance analytics</h4>
            <p className="text-slate-400 small mb-0">
              course metrics and downloadable reports for {courseCode}.
            </p>
          </div>
          <div className="d-flex flex-wrap gap-2">
            <Button
              variant="outline-light"
              size="sm"
              disabled={!!exporting}
              onClick={() => handleExport('csv')}
            >
              {exporting === 'csv' ? <Spinner size="sm" /> : 'export csv'}
            </Button>
            <Button
              variant="outline-light"
              size="sm"
              disabled={!!exporting}
              onClick={() => handleExport('xlsx')}
            >
              {exporting === 'xlsx' ? <Spinner size="sm" /> : 'export excel'}
            </Button>
            <Button
              className="savs-btn-primary"
              size="sm"
              disabled={!!exporting}
              onClick={() => handleExport('pdf')}
            >
              {exporting === 'pdf' ? <Spinner size="sm" /> : 'export pdf'}
            </Button>
          </div>
        </div>

        <Row className="g-3 mb-4">
          {metrics.map((metric) => (
            <Col xs={6} lg={3} key={metric.label}>
              <div className="analytics-metric-card p-3 h-100">
                <div className="fs-3 fw-bold" style={{ color: metric.color }}>{metric.value}</div>
                <div className="fw-semibold small text-capitalize">{metric.label}</div>
                <small className="text-slate-400">{metric.hint}</small>
              </div>
            </Col>
          ))}
        </Row>

        <Row className="g-2">
          <Col xs={6} md={3}>
            <Badge bg="secondary" className="w-100 py-2">
              {analytics?.enrolled_students ?? 0} enrolled
            </Badge>
          </Col>
          <Col xs={6} md={3}>
            <Badge bg="info" className="w-100 py-2">
              {analytics?.total_sessions ?? 0} sessions
            </Badge>
          </Col>
          <Col xs={6} md={3}>
            <Badge bg="success" className="w-100 py-2">
              {analytics?.present_count ?? 0} present
            </Badge>
          </Col>
          <Col xs={6} md={3}>
            <Badge bg="warning" className="w-100 py-2 text-dark">
              {analytics?.partial_count ?? 0} partial
            </Badge>
          </Col>
        </Row>
      </div>

      <FraudAlertsPanel courseId={courseId} />
    </>
  );
}
