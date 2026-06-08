import { Container, Row, Col, Button, Badge } from 'react-bootstrap';
import { Link } from 'react-router-dom';

export default function Home() {
  return (
    <div className="home-hero min-h-screen flex flex-col">
      <Container className="flex-grow-1 d-flex align-items-center py-5 position-relative">
        <Row className="w-100 justify-content-center">
          <Col lg={8}>
            <div className="text-center mb-5">
              <Badge bg="success" className="badge-live mb-3 px-3 py-2">
                LIVE ATTENDANCE PLATFORM
              </Badge>
              <h1 className="display-4 fw-bold mb-3 text-white home-hero-title">
                Smart <span className="gradient-text">Attendance</span> Verification
              </h1>
              <p className="lead text-slate-200 col-lg-10 mx-auto home-hero-subtitle">
                Lecturers run live sessions with a classroom PIN. Students check in
                with three simple fields, or receive assisted check-in directly from
                their lecturer in class.
              </p>
            </div>

            <Row className="g-4 justify-content-center">
              <Col md={5}>
                <div className="glass-card p-4 h-100">
                  <h4 className="text-teal-400 fw-bold mb-2">Student Check-In</h4>
                  <p className="text-slate-400 small mb-4">
                    Enter your registration number, course code, and the PIN displayed
                    by your lecturer. No account required.
                  </p>
                  <Button as={Link} to="/checkin" className="savs-btn-primary w-100">
                    Check In Now
                  </Button>
                </div>
              </Col>
              <Col md={5}>
                <div className="glass-card p-4 h-100">
                  <h4 className="fw-bold mb-2" style={{ color: '#a78bfa' }}>Lecturer Portal</h4>
                  <p className="text-slate-400 small mb-3">
                    Create one account, add all your courses, and manage lectures and attendance from each course.
                  </p>
                  <Button as={Link} to="/lecturer/register" variant="outline-light" className="w-100 mb-2">
                    Create Account
                  </Button>
                  <Button as={Link} to="/lecturer/login" className="savs-btn-primary w-100">
                    Sign In
                  </Button>
                </div>
              </Col>
            </Row>
          </Col>
        </Row>
      </Container>
    </div>
  );
}
