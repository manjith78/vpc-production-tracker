import { useNavigate, Link } from 'react-router-dom'

export default function Navbar() {
  const navigate = useNavigate()
  const username = localStorage.getItem('vpc_username') || 'admin'

  const logout = () => {
    localStorage.clear()
    navigate('/login')
  }

  return (
    <div className="navbar">
      <Link to="/" className="brand">
        <div className="brand-icon">VPC</div>
        <div>
          <div className="brand-name">Venkateswara Poly Creation</div>
          <div className="brand-sub">Daily production tracker</div>
        </div>
      </Link>

      <div className="nav-links">
        <Link to="/">Dashboard</Link>
        <Link to="/add">Add Entry</Link>
        <Link to="/entries">All Entries</Link>
        <Link to="/search/operator">Operator</Link>
        <Link to="/search/helper">Helper</Link>
        <Link to="/search/date">Date</Link>
        <Link to="/search/processed_by">Processed By</Link>
        <Link to="/jobs">Jobs</Link>
        <Link to="/machines">Machines</Link>
      </div>

      <div className="user-menu">
        <span>👤 {username}</span>
        <Link to="/change-password">Change Password</Link>
        <a onClick={logout}>Logout</a>
      </div>
    </div>
  )
}
