import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import Navbar from '../components/Navbar'
import { apiJobs } from '../api'

export default function Jobs() {
  const [jobs, setJobs] = useState([])
  const navigate = useNavigate()
  useEffect(() => { apiJobs().then(r => setJobs(r.data.jobs)) }, [])

  return (
    <>
      <Navbar />
      <div className="container">
        <div className="page-title">Jobs</div>
        <div className="page-subtitle">Click a job to see all its entries</div>
        {jobs.length === 0
          ? <div className="card empty-state">No jobs recorded yet.</div>
          : <div className="job-grid">
              {jobs.map(j => (
                <div key={j.job} className="job-card"
                  onClick={() => navigate('/search/job', { state: { searchTerm: j.job } })}>
                  <div className="job-name">{j.job}</div>
                  <div className="job-meta">{j.entry_count} entries · {j.total_pcs} pcs</div>
                </div>
              ))}
            </div>
        }
      </div>
    </>
  )
}
