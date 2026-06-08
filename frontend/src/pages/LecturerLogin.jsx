import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Container, Form, Button, Spinner } from 'react-bootstrap';
import { authApi } from '../services/api';
import { showLoginSuccess, showError } from '../utils/alerts';
import { saveSession } from '../utils/auth';
import PageShell from '../components/PageShell';

export default function LecturerLogin() {
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const { data } = await authApi.login(username, password);
      saveSession(data.access_token, data.user);
      showLoginSuccess();
      navigate('/lecturer/dashboard');
    } catch {
      showError('Invalid username or password');
    } finally {
      setLoading(false);
    }
  };

  return (
    <PageShell
      watermark
      className="min-h-screen"
      contentClassName="d-flex align-items-center justify-content-center min-vh-100 w-100 px-3"
    >
      <Container style={{ maxWidth: 440 }} className="p-0">
        <div className="glass-card p-5">
          <div className="text-center mb-4">
            <h2 className="fw-bold gradient-text">Lecturer Sign In</h2>
            <p className="text-slate-400 small">Access your attendance dashboard</p>
          </div>

          <Form onSubmit={handleSubmit}>
            <Form.Group className="mb-3">
              <Form.Control
                placeholder="username"
                aria-label="Username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
              />
            </Form.Group>
            <Form.Group className="mb-4">
              <Form.Control
                type="password"
                placeholder="password"
                aria-label="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </Form.Group>
            <Button type="submit" className="savs-btn-primary w-100" disabled={loading}>
              {loading ? <Spinner size="sm" /> : 'Sign In'}
            </Button>
          </Form>

          <div className="text-center mt-4">
            <p className="text-slate-400 small mb-2">
              New lecturer?{' '}
              <Link to="/lecturer/register" className="text-teal-400">Create an account</Link>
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
