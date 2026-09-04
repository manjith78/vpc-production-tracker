import { useState, useEffect } from 'react'
import Navbar from '../components/Navbar'
import { apiMachines, apiAddMachine, apiDeleteMachine } from '../api'

export default function Machines() {
  const [machines, setMachines] = useState([])
  const [loading, setLoading] = useState(false)
  const [newName, setNewName] = useState('')
  const [addError, setAddError] = useState('')
  const [addLoading, setAddLoading] = useState(false)
  const [deletingId, setDeletingId] = useState(null)
  const [deleteError, setDeleteError] = useState('')

  const fetchMachines = () => {
    setLoading(true)
    apiMachines()
      .then(r => setMachines(r.data.machines))
      .catch(() => { })
      .finally(() => setLoading(false))
  }

  useEffect(() => { fetchMachines() }, [])

  const handleAdd = async (e) => {
    e.preventDefault()
    setAddError('')
    const name = newName.trim()
    if (!name) return
    setAddLoading(true)
    try {
      await apiAddMachine(name)
      setNewName('')
      fetchMachines()
    } catch (err) {
      setAddError(err.response?.data?.error || 'Failed to add machine.')
    } finally {
      setAddLoading(false)
    }
  }

  const handleDelete = async (m) => {
    const ok = window.confirm(`Remove "${m.name}" from the machine list?\n\nExisting entries already saved with this machine are not affected.`)
    if (!ok) return
    setDeleteError('')
    setDeletingId(m.id)
    try {
      await apiDeleteMachine(m.id)
      setMachines(prev => prev.filter(x => x.id !== m.id))
    } catch (err) {
      setDeleteError(err.response?.data?.error || 'Failed to delete machine.')
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <>
      <Navbar />
      <div className="container">
        <div className="page-title">Machines</div>
        <div className="page-subtitle">Add or remove machines shown in the Machine dropdown</div>

        <div className="card">
          <div style={{ fontSize: '15px', fontWeight: '600', marginBottom: '15px' }}>Add Machine</div>
          {addError && <div className="error-banner">{addError}</div>}
          <form onSubmit={handleAdd} className="form-row" style={{ alignItems: 'flex-end' }}>
            <div className="form-group">
              <label>Machine Name *</label>
              <input
                type="text"
                value={newName}
                onChange={e => setNewName(e.target.value)}
                placeholder="e.g. Unit 3 Lamination"
              />
            </div>
            <div className="form-group">
              <button type="submit" className="btn btn-primary btn-full" disabled={addLoading || !newName.trim()}>
                {addLoading ? 'Adding...' : '+ Add Machine'}
              </button>
            </div>
          </form>
        </div>

        {deleteError && <div className="error-banner">{deleteError}</div>}

        <div className="card">
          <div style={{ fontSize: '15px', fontWeight: '600', marginBottom: '15px' }}>
            {loading ? 'Loading...' : `${machines.length} machine(s)`}
          </div>
          {machines.length === 0 && !loading
            ? <div className="empty-state">No machines yet. Add one above.</div>
            : <div className="table-wrap">
              <table>
                <thead><tr><th>Machine</th><th>Actions</th></tr></thead>
                <tbody>
                  {machines.map(m => (
                    <tr key={m.id}>
                      <td>{m.name}</td>
                      <td>
                        <button
                          className="btn btn-outline"
                          style={{ padding: '5px 10px', fontSize: '13px', color: '#c0392b', borderColor: '#c0392b' }}
                          onClick={() => handleDelete(m)}
                          disabled={deletingId === m.id}
                        >
                          {deletingId === m.id ? 'Removing...' : '🗑️ Remove'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          }
        </div>
      </div>
    </>
  )
}
