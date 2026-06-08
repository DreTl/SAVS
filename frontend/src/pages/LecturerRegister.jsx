import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Container, Form, Button, Spinner, Row, Col } from 'react-bootstrap';
import { authApi } from '../services/api';
import { showRegisterSuccess, showError } from '../utils/alerts';
import { saveSession } from '../utils/auth';
import PageShell from '../components/PageShell';

export default function LecturerRegister() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({
    full_name: '',
    username: '',
    email: '',
    password: '',
    confirm_password: '',
  });

  const update = (field) => (e) => setForm({ ...form, [field]: e.target.value });

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (form.password !== form.confirm_password) {
      showError('Passwords do not match');
      return;
    }
    if (form.password.length < 6) {
      showError('Password must be at least 6 characters');
      return;
    }

    setLoading(true);
    try {
      const { data } = await authApi.register({
        full_name: form.full_name.trim(),
        username: form.username.trim(),
        email: form.email.trim(),
        password: form.password,
      });
      saveSession(data.access_token, data.user);
      showRegisterSuccess(form.full_name.trim());
      navigate('/lecturer/dashboard');
    } catch (e) {
      showError(e.response?.data?.message || 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <PageShell
      watermark
      className="min-h-screen"
      contentClassName="d-flex align-items-center justify-content-center min-vh-100 w-100 px-3 py-4"
    >
      <Container style={{ maxWidth: 520 }} className="p-0">
        <div className="glass-card p-5">
          <div className="text-center mb-4">
            <h2 className="fw-bold gradient-text">Create Lecturer Account</h2>
            <p className="text-slate-400 small">
              Register once, then add your courses from the dashboard after sign-in.
            </p>
          </div>

          <Form onSubmit={handleSubmit}>
            <Row>
              <Col md={6}>
                <Form.Group className="mb-3">
                  <Form.Control
                    placeholder="full name"
                    aria-label="Full name"
                    value={form.full_name}
                    onChange={update('full_name')}
                    required
                  />
                </Form.Group>
              </Col>
              <Col md={6}>
                <Form.Group className="mb-3">
                  <Form.Control
                    placeholder="username"
                    aria-label="Username"
                    value={form.username}
                    onChange={update('username')}
                    required
                  />
                </Form.Group>
              </Col>
            </Row>

            <Form.Group className="mb-3">
              <Form.Control
                type="email"
                placeholder="email address"
                aria-label="Email address"
                value={form.email}
                onChange={update('email')}
                required
              />
            </Form.Group>

            <Row>
              <Col md={6}>
                <Form.Group className="mb-3">
                  <Form.Control
                    type="password"
                    placeholder="password"
                    aria-label="Password"
                    value={form.password}
                    onChange={update('password')}
                    required
                  />
                </Form.Group>
              </Col>
              <Col md={6}>
                <Form.Group className="mb-4">
                  <Form.Control
                    type="password"
                    placeholder="confirm password"
                    aria-label="Confirm password"
                    value={form.confirm_password}
                    onChange={update('confirm_password')}
                    required
                  />
                </Form.Group>
              </Col>
            </Row>

            <Button type="submit" className="savs-btn-primary w-100" disabled={loading}>
              {loading ? <Spinner size="sm" /> : 'Create Account'}
            </Button>
          </Form>

          <div className="text-center mt-4">
            <p className="text-slate-400 small mb-2">
              Already registered?{' '}
              <Link to="/lecturer/login" className="text-teal-400">Sign in</Link>
            </p>
            <Link to="/" className="text-slate-400 small text-decoration-none">
              back to home
            </Link>
          </div>
        </div>
      </Container>
    </PageShell>
  );
}
