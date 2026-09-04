import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import Navbar from '../components/Navbar'
import { apiDashboard } from '../api'

export default function Dashboard() {
  const [data, setData] = useState(null)
  const navigate = useNavigate()

  useEffect(() => {
    apiDashboard().then(res => setData(res.data)).catch(() => {})
  }, [])

  return (
    <>
      <Navbar />
      <div className="container">
        <div className="page-title">Dashboard</div>
        <div className="page-subtitle">Today's overview at a glance</div>
        <div className="stats-grid">
          <div className="stat-card"><div className="stat-label">Today's entries</div><div className="stat-value">{data?.today_count ?? '-'}</div></div>
          <div className="stat-card"><div className="stat-label">Total pcs today</div><div className="stat-value">{data?.today_pcs ?? '-'}</div></div>
          <div className="stat-card"><div className="stat-label">Active jobs</div><div className="stat-value">{data?.active_jobs ?? '-'}</div></div>
        </div>
        <div className="page-subtitle">Recent entries</div>
        {data?.recent?.length === 0
          ? <div className="card empty-state">No entries yet. Click "Add Entry" to get started.</div>
          : <div className="table-wrap"><table>
              <thead><tr><th>Date</th><th>Machine</th><th>Job</th><th>Pcs</th><th>Operator</th><th>Helper</th></tr></thead>
              <tbody>
                {data?.recent?.map(r => (
                  <tr key={r.id}>
                    <td>{r.entry_date}</td><td>{r.machine}</td><td>{r.job}</td>
                    <td>{r.pcs || '-'}</td><td>{r.operator}</td><td>{r.helper || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table></div>
        }
        <div className="btn-row" style={{marginTop:'20px'}}>
          <button className="btn btn-primary" onClick={() => navigate('/add')}>Add Entry</button>
          <button className="btn btn-outline" onClick={() => navigate('/search/operator')}>Search Operator</button>
          <button className="btn btn-outline" onClick={() => navigate('/search/helper')}>Search Helper</button>
          <button className="btn btn-outline" onClick={() => navigate('/jobs')}>View Jobs</button>
        </div>
      </div>
    </>
  )
}
