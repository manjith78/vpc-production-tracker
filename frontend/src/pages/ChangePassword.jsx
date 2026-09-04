import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Navbar from '../components/Navbar'
import { apiChangePassword } from '../api'

// IMPORTANT: defined OUTSIDE ChangePassword (module level), not inside it.
// Declaring this inside the component body would recreate the PwField
// function on every render, so React treats it as a brand-new component
// type each time and remounts the <input> after every keystroke -
// which is exactly why typing only registered one letter at a time.
function PwField({ label, name, showKey, value, show, onChange, onToggleShow }) {
  return (
    <div>
      <label>{label}</label>
      <div className="pw-wrap">
        <input
          type={show ? 'text' : 'password'}
          value={value}
          onChange={e => onChange(name, e.target.value)}
        />
        <button type="button" className="pw-eye" onClick={() => onToggleShow(showKey)}>
          {show ? '🙈' : '👁️'}
        </button>
      </div>
    </div>
  )
}

export default function ChangePassword() {
  const [form, setForm] = useState({ current_password:'', new_password:'', confirm_password:'' })
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [show, setShow] = useState({cur:false, nw:false, con:false})
  const navigate = useNavigate()

  const set = (name, value) => setForm(f => ({...f, [name]: value}))
  const toggleShow = (showKey) => setShow(s => ({...s, [showKey]: !s[showKey]}))

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError(''); setSuccess('')
    if (form.new_password !== form.confirm_password) { setError('New passwords do not match.'); return }
    if (form.new_password.length < 6) { setError('Password must be at least 6 characters.'); return }
    try {
      await apiChangePassword(form)
      setSuccess('Password changed successfully.')
      setForm({ current_password:'', new_password:'', confirm_password:'' })
    } catch (err) { setError(err.response?.data?.error || 'Failed to change password.') }
  }

  return (
    <>
      <Navbar />
      <div className="container">
        <div className="page-title">Change Password</div>
        <div className="page-subtitle">Update your login password</div>
        <div className="card" style={{maxWidth:'480px'}}>
          {error && <div className="error-banner">{error}</div>}
          {success && <div className="success-banner">{success}</div>}
          <form onSubmit={handleSubmit}>
            <PwField label="Current Password" name="current_password" showKey="cur"
              value={form.current_password} show={show.cur} onChange={set} onToggleShow={toggleShow} />
            <PwField label="New Password" name="new_password" showKey="nw"
              value={form.new_password} show={show.nw} onChange={set} onToggleShow={toggleShow} />
            <PwField label="Confirm New Password" name="confirm_password" showKey="con"
              value={form.confirm_password} show={show.con} onChange={set} onToggleShow={toggleShow} />
            <div className="btn-row">
              <button type="submit" className="btn btn-primary">Update Password</button>
              <button type="button" className="btn btn-outline" onClick={() => navigate('/')}>Cancel</button>
            </div>
          </form>
        </div>
      </div>
    </>
  )
}
