import { useState } from 'react'
import { Link } from 'react-router-dom'
import { apiForgotVerify, apiForgotReset } from '../api'

export default function ForgotPassword() {
  const [step, setStep] = useState(1)
  const [username, setUsername] = useState('')
  const [answer, setAnswer] = useState('')
  const [resetToken, setResetToken] = useState('')
  const [newPass, setNewPass] = useState('')
  const [confirmPass, setConfirmPass] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const verify = async (e) => {
    e.preventDefault(); setError('')
    setLoading(true)
    try {
      const res = await apiForgotVerify(username.trim(), answer.trim())
      setResetToken(res.data.reset_token)
      setStep(2)
    } catch (err) { setError(err.response?.data?.error || 'Verification failed.') }
    finally { setLoading(false) }
  }

  const reset = async (e) => {
    e.preventDefault(); setError('')
    if (newPass !== confirmPass) { setError('Passwords do not match.'); return }
    if (newPass.length < 6) { setError('Password must be at least 6 characters.'); return }
    setLoading(true)
    try {
      await apiForgotReset(resetToken, newPass, confirmPass)
      setStep(3)
    } catch (err) { setError(err.response?.data?.error || 'Reset failed.') }
    finally { setLoading(false) }
  }

  return (
    <div className="auth-wrapper">
      <div className="auth-card">
        <div className="auth-logo">
          <div className="auth-logo-icon">VP</div>
          <div>
            <div className="auth-logo-name">Venkateswara Poly Creation</div>
            <div className="auth-logo-sub">Daily production tracker</div>
          </div>
        </div>

        {step === 3 && (
          <>
            <div className="success-banner">Password reset successfully. You can now log in.</div>
            <div className="auth-footer"><Link to="/login">Back to login</Link></div>
          </>
        )}

        {step === 2 && (
          <>
            <div className="auth-title">Set New Password</div>
            <div className="auth-subtitle">Enter your new password below</div>
            {error && <div className="error-banner">{error}</div>}
            <form onSubmit={reset}>
              <label>New Password</label>
              <input type="password" value={newPass} onChange={e => setNewPass(e.target.value)} placeholder="Min 6 characters" />
              <label>Confirm Password</label>
              <input type="password" value={confirmPass} onChange={e => setConfirmPass(e.target.value)} placeholder="Re-enter password" />
              <button type="submit" className="btn btn-primary btn-full" disabled={loading}>
                {loading ? 'Resetting...' : 'Reset Password'}
              </button>
            </form>
            <div className="auth-footer"><Link to="/login">Back to login</Link></div>
          </>
        )}

        {step === 1 && (
          <>
            <div className="auth-title">Forgot Password</div>
            <div className="auth-subtitle">Answer your security question to reset your password</div>
            {error && <div className="error-banner">{error}</div>}
            <form onSubmit={verify}>
              <label>Username</label>
              <input type="text" value={username} onChange={e => setUsername(e.target.value)} placeholder="Enter username" autoFocus />
              <label>Security Question</label>
              <input type="text" value="What is the company name?" disabled style={{background:'#f3f5f7',color:'#647184'}} />
              <label>Security Answer</label>
              <input type="text" value={answer} onChange={e => setAnswer(e.target.value)}
                placeholder="venkateswara poly creation" />
              <p className="hint">Type answer in small letters exactly</p>
              <button type="submit" className="btn btn-primary btn-full" disabled={loading}>
                {loading ? 'Verifying...' : 'Verify & Continue'}
              </button>
            </form>
            <div className="auth-footer"><Link to="/login">Back to login</Link></div>
          </>
        )}
      </div>
    </div>
  )
}
