import { useState, useEffect } from 'react'
import { useParams, useLocation } from 'react-router-dom'
import Navbar from '../components/Navbar'
import { apiSearch } from '../api'

const LABELS = { operator: 'Operator', helper: 'Helper', date: 'Date', job: 'Job', processed_by: 'Processed By' }

export default function Search() {
  const { field } = useParams()
  const location = useLocation()
  const [name, setName] = useState('')
  const [rows, setRows] = useState(null)
  const [stats, setStats] = useState(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    const pre = location.state?.searchTerm
    if (pre) { setName(pre); doSearch(pre) }
  }, [field])

  const doSearch = async (val) => {
    const q = val !== undefined ? val : name
    if (!q.trim()) return
    setLoading(true)
    try {
      const res = await apiSearch(field, q.trim())
      setRows(res.data.rows)
      setStats(res.data.stats)
    } catch { setRows([]) }
    finally { setLoading(false) }
  }

  const cols = {
    operator: ['entry_date', 'machine', 'job', 'description', 'pcs', 'weight', 'wastage', 'helper', 'processed_by', 'shift'],
    helper: ['entry_date', 'machine', 'job', 'description', 'pcs', 'weight', 'wastage', 'operator', 'processed_by', 'shift'],
    date: ['invoice_number', 'entry_date', 'machine', 'job', 'description', 'pcs', 'weight', 'wastage', 'operator', 'helper', 'processed_by', 'shift'],
    job: ['entry_date', 'machine', 'description', 'pcs', 'weight', 'wastage', 'operator', 'helper', 'processed_by', 'shift'],
    processed_by: ['entry_date', 'operator', 'helper', 'job', 'pcs', 'weight', 'wastage', 'description', 'shift'],
  }

  const heads = {
    entry_date: 'Date', machine: 'Machine', job: 'Job', description: 'Description',
    pcs: 'Pcs', weight: 'Weight', wastage: 'Wastage', operator: 'Operator',
    helper: 'Helper', processed_by: 'Processed By', shift: 'Shift', invoice_number: 'Invoice No'
  }

  return (
    <>
      <Navbar />
      <div className="container">
        <div className="page-title">Search by {LABELS[field]}</div>
        <div className="page-subtitle">Find all entries linked to a {LABELS[field]?.toLowerCase()}</div>
        <div className="search-bar">
          {field === 'date'
            ? <input type="date" value={name} onChange={e => setName(e.target.value)} />
            : <input type="text" value={name} onChange={e => setName(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') doSearch() }}
              placeholder={`e.g. ${field === 'operator' ? 'Pandiyan' : field === 'helper' ? 'Raju' : 'Menaka mills'}`} />
          }
          <button className="btn btn-primary" onClick={() => doSearch()} disabled={loading}>
            {loading ? 'Searching...' : 'Search'}
          </button>
        </div>

        {rows !== null && (
          rows.length === 0
            ? <div className="card empty-state">No records found for "{name}".</div>
            : <>
              <span className="badge">{rows.length} record(s) found</span>
              {stats && (
                <div className="stats-grid">
                  <div className="stat-card"><div className="stat-label">Total pcs</div><div className="stat-value">{stats.total_pcs}</div></div>
                  <div className="stat-card"><div className="stat-label">Jobs involved</div><div className="stat-value">{stats.distinct_jobs}</div></div>
                  <div className="stat-card"><div className="stat-label">Days active</div><div className="stat-value">{stats.distinct_dates}</div></div>
                </div>
              )}
              <div className="table-wrap"><table>
                <thead><tr>{(cols[field] || []).map(c => <th key={c}>{heads[c]}</th>)}</tr></thead>
                <tbody>
                  {rows.map(r => (
                    <tr key={r.id}>
                      {(cols[field] || []).map(c => <td key={c}>{r[c] || '-'}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table></div>
            </>
        )}
      </div>
    </>
  )
}