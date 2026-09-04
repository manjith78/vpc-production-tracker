import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { apiLogin } from '../api'

export default function Login() {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const navigate = useNavigate()

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    if (!username.trim() || !password.trim()) {
      setError('Please enter both username and password.')
      return
    }
    setLoading(true)
    try {
      const res = await apiLogin(username.trim(), password)
      localStorage.setItem('vpc_token', res.data.token)
      localStorage.setItem('vpc_username', res.data.username)
      navigate('/')
    } catch (err) {
      if (err.response?.data?.error) setError(err.response.data.error)
      else if (err.code === 'ERR_NETWORK') setError('Cannot connect to server. Make sure Flask is running on port 5000.')
      else setError('Login failed. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="auth-wrapper">
      <div className="auth-card">
        <div className="auth-logo">
          <div className="auth-logo-icon">VPC</div>
          <div>
            <div className="auth-logo-name">Venkateswara Poly Creation</div>
            <div className="auth-logo-sub">Daily production tracker</div>
          </div>
        </div>
        <div className="auth-title">Welcome back</div>
        <div className="auth-subtitle">Sign in to access the production tracker</div>
        {error && <div className="error-banner">{error}</div>}
        <form onSubmit={handleSubmit}>
          <label>Username</label>
          <input type="text" value={username} onChange={e => setUsername(e.target.value)}
            placeholder="Enter username" autoFocus />
          <label>Password</label>
          <div className="pw-wrap">
            <input type={showPw ? 'text' : 'password'} value={password}
              onChange={e => setPassword(e.target.value)} placeholder="Enter password" />
            <button type="button" className="pw-eye" onClick={() => setShowPw(!showPw)}>
              {showPw ? '🙈' : '👁️'}
            </button>
          </div>
          <p className="hint">Default: username <strong>admin</strong> / password <strong>admin123</strong></p>
          <button type="submit" className="btn btn-primary btn-full" disabled={loading}>
            {loading ? 'Signing in...' : 'Sign in'}
          </button>
        </form>
        <div className="auth-footer"><Link to="/forgot-password">Forgot password?</Link></div>
      </div>
    </div>
  )
}