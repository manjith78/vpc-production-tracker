import { useState, useEffect, useRef } from 'react'
import Navbar from '../components/Navbar'
import SuggestInput from '../components/SuggestInput'
import { apiGetEntries, apiUpdateEntry, apiDeleteEntry, apiMachines } from '../api'

export default function AllEntries() {
  const [rows, setRows] = useState([])
  const [machines, setMachines] = useState([])
  const [loading, setLoading] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [activeSearch, setActiveSearch] = useState('')

  const [editingRow, setEditingRow] = useState(null)
  const [editForm, setEditForm] = useState({
    invoice_number: '', entry_date: '', machine: '', job: '',
    description: '', pcs: '', weight: '', operator: '', helper: '',
    processed_by: '', shift: '', wastage: ''
  })
  const [editError, setEditError] = useState('')
  const [editLoading, setEditLoading] = useState(false)

  const [deletingId, setDeletingId] = useState(null)
  const [deleteError, setDeleteError] = useState('')

  // ---- UI only: horizontal scrolling helpers for the entries table ----
  const scrollRef = useRef(null)
  const [isPanning, setIsPanning] = useState(false)

  const scrollTableBy = (dx) => {
    if (scrollRef.current) scrollRef.current.scrollBy({ left: dx, behavior: 'smooth' })
  }
  const scrollTableTo = (left) => {
    if (scrollRef.current) scrollRef.current.scrollTo({ left, behavior: 'smooth' })
  }

  // Click-and-drag to pan the table (ignored on buttons / inputs / links)
  const handlePanStart = (e) => {
    if (e.button !== 0) return
    if (e.target.closest('button, input, select, textarea, a')) return
    const el = scrollRef.current
    if (!el) return
    const startX = e.clientX, startY = e.clientY
    const startLeft = el.scrollLeft, startTop = el.scrollTop
    let moved = false
    const onMove = (ev) => {
      const dx = ev.clientX - startX, dy = ev.clientY - startY
      if (!moved && Math.abs(dx) + Math.abs(dy) < 4) return
      if (!moved) { moved = true; setIsPanning(true) }
      el.scrollLeft = startLeft - dx
      el.scrollTop = startTop - dy
    }
    const onUp = () => {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
      setIsPanning(false)
    }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
  }

  const fetchEntries = () => {
    setLoading(true)
    apiGetEntries()
      .then(r => setRows(r.data.rows))
      .catch(() => { })
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    fetchEntries()
    apiMachines().then(r => setMachines(r.data.machines)).catch(() => { })
  }, [])

  const machineNames = machines.map(m => m.name)

  const handleSearch = () => setActiveSearch(searchQuery.trim())
  const handleClearSearch = () => { setSearchQuery(''); setActiveSearch('') }

  // Normalizes a key or string for loose comparison:
  // lowercases and strips anything that isn't a letter/number.
  // "invoice_number", "invoiceNumber", "Invoice No", "InvoiceNo"
  // all normalize to "invoicenumber" / "invoiceno" so we can match
  // whatever casing/naming convention the backend actually uses.
  const normalizeKey = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, '')

  // Pulls a value out of the row no matter how the backend spells the key.
  // Instead of checking a fixed list of exact spellings, it scans every
  // key on the row object and compares normalized forms. This fixes cases
  // where the previous exact-match list (invoice_number/invoiceNumber/
  // InvoiceNumber etc.) didn't happen to include the backend's real key,
  // which silently produced an empty string on Edit.
  const pick = (row, ...candidateKeys) => {
    const wanted = candidateKeys.map(normalizeKey)
    for (const rowKey of Object.keys(row || {})) {
      if (wanted.includes(normalizeKey(rowKey))) {
        const val = row[rowKey]
        if (val !== undefined && val !== null && val !== '') return val
      }
    }
    return ''
  }

  // Normalizes older saved shift values ("Day Shift" / "Night Shift")
  // to the current dropdown options ("Day" / "Night") so existing
  // entries still prefill correctly in the Edit form.
  const normalizeShift = (val) => {
    if (!val) return ''
    const v = String(val).trim().toLowerCase()
    if (v === 'day' || v === 'day shift') return 'Day'
    if (v === 'night' || v === 'night shift') return 'Night'
    return val
  }

  // A <select> only shows a value as "selected" if it matches one of its
  // <option> values EXACTLY (case + whitespace sensitive). If the saved
  // machine name has different casing or stray spaces than the MACHINES
  // list, the browser can't match it to any option and the dropdown just
  // renders blank - forcing the user to re-pick it even though a value
  // was saved. This normalizes to the canonical spelling from MACHINES
  // when it matches loosely, and otherwise falls back to the raw trimmed
  // value (which we then add as an extra option below so it still shows).
  const normalizeMachine = (val) => {
    if (!val) return ''
    const trimmed = String(val).trim()
    const match = machineNames.find(m => m.toLowerCase() === trimmed.toLowerCase())
    return match || trimmed
  }

  const startEdit = (row) => {
    setEditError('')
    setEditForm({
      invoice_number: pick(row, 'invoice_number', 'invoiceNumber', 'InvoiceNumber', 'invoice_no', 'invoiceNo', 'InvoiceNo'),
      entry_date: pick(row, 'entry_date', 'entryDate', 'date', 'Date'),
      machine: normalizeMachine(pick(row, 'machine', 'Machine')),
      job: pick(row, 'job', 'Job'),
      description: pick(row, 'description', 'Description'),
      pcs: pick(row, 'pcs', 'Pcs', 'pieces'),
      weight: pick(row, 'weight', 'Weight'),
      operator: pick(row, 'operator', 'Operator'),
      helper: pick(row, 'helper', 'Helper'),
      processed_by: pick(row, 'processed_by', 'processedBy', 'ProcessedBy'),
      shift: normalizeShift(pick(row, 'shift', 'Shift')),
      wastage: pick(row, 'wastage', 'Wastage')
    })
    setEditingRow(row)
  }

  const setEditVal = (k, v) => setEditForm(f => ({ ...f, [k]: v }))

  const handleEditSubmit = async (e) => {
    e.preventDefault()
    setEditError('')
    if (!editForm.entry_date || !editForm.machine || !editForm.job || !editForm.operator || !editForm.shift) {
      setEditError('Please fill all required fields.')
      return
    }
    setEditLoading(true)
    try {
      await apiUpdateEntry(editingRow.id, editForm)
      setEditingRow(null)
      fetchEntries()
    } catch (err) {
      setEditError(err.response?.data?.error || 'Failed to update entry.')
    } finally {
      setEditLoading(false)
    }
  }

  const handleDelete = async (row) => {
    const ok = window.confirm(
      `Are you sure you want to delete this entry?\n\nJob: ${row.job || '-'}\nDate: ${row.entry_date || '-'}\n\nThis cannot be undone.`
    )
    if (!ok) return
    setDeleteError('')
    setDeletingId(row.id)
    try {
      await apiDeleteEntry(row.id)
      setRows(prev => prev.filter(r => r.id !== row.id))
    } catch (err) {
      setDeleteError(err.response?.data?.error || 'Failed to delete entry.')
    } finally {
      setDeletingId(null)
    }
  }

  const filteredRows = rows.filter(r => {
    if (!activeSearch) return true
    const term = activeSearch.toLowerCase()
    return (
      (r.job && r.job.toLowerCase().includes(term)) ||
      (r.operator && r.operator.toLowerCase().includes(term)) ||
      (r.helper && r.helper.toLowerCase().includes(term)) ||
      (r.processed_by && r.processed_by.toLowerCase().includes(term)) ||
      (r.invoice_number && r.invoice_number.toLowerCase().includes(term)) ||
      (r.description && r.description.toLowerCase().includes(term)) ||
      (r.machine && r.machine.toLowerCase().includes(term)) ||
      (r.shift && r.shift.toLowerCase().includes(term)) ||
      (r.entry_date && r.entry_date.toLowerCase().includes(term))
    )
  })

  // If the machine saved on the row being edited isn't an exact member of
  // MACHINES (e.g. it's an older/renamed value), include it as an extra
  // option so the dropdown still displays it instead of showing blank.
  const machineOptions = (editForm.machine && !machineNames.includes(editForm.machine))
    ? [editForm.machine, ...machineNames]
    : machineNames

  return (
    <>
      <div className="entries-layout">
      <Navbar />
      <div className="container container-wide">
        <div className="page-title">All Entries</div>
        <div className="page-subtitle">
          {loading ? 'Loading records...' : `${filteredRows.length} record(s) matching`}
        </div>

        <div className="search-bar">
          <input
            type="text"
            placeholder="Search by job, operator, helper, machine, processed by..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') handleSearch() }}
          />
          <button className="btn btn-primary" onClick={handleSearch}>Search</button>
          {activeSearch && (
            <button className="btn btn-outline" onClick={handleClearSearch}>Clear</button>
          )}
          <div className="scroll-btns">
            <button type="button" className="btn btn-outline" title="Jump to first column" onClick={() => scrollTableTo(0)}>⏮</button>
            <button type="button" className="btn btn-outline" title="Scroll left" onClick={() => scrollTableBy(-450)}>◀</button>
            <button type="button" className="btn btn-outline" title="Scroll right" onClick={() => scrollTableBy(450)}>▶</button>
            <button type="button" className="btn btn-outline" title="Jump to last column" onClick={() => scrollTableTo(99999)}>⏭</button>
          </div>
        </div>

        {deleteError && <div className="error-banner">{deleteError}</div>}

        {filteredRows.length === 0
          ? <div className="card empty-state">No entries found.</div>
          : <div
            className={'entries-scroll' + (isPanning ? ' panning' : '')}
            ref={scrollRef}
            tabIndex={0}
            onMouseDown={handlePanStart}
          ><table className="entries-table">
            <thead><tr>
              <th>Invoice No</th><th>Date</th><th>Machine</th><th>Job</th>
              <th className="col-desc">Description</th><th>Pcs</th><th>Weight</th><th>Wastage</th>
              <th>Operator</th><th>Helper</th><th>Processed By</th><th>Shift</th>
              <th className="col-actions">Actions</th>
            </tr></thead>
            <tbody>
              {filteredRows.map(r => (
                <tr key={r.id}>
                  <td>{r.invoice_number || '-'}</td><td>{r.entry_date}</td>
                  <td>{r.machine}</td><td>{r.job}</td>
                  <td className="col-desc">{r.description || '-'}</td><td>{r.pcs || '-'}</td>
                  <td>{r.weight || '-'}</td><td>{r.wastage || '-'}</td>
                  <td>{r.operator}</td><td>{r.helper || '-'}</td>
                  <td>{r.processed_by || '-'}</td><td>{r.shift || '-'}</td>
                  <td className="col-actions">
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <button className="btn btn-outline" style={{ padding: '5px 10px', fontSize: '13px' }} onClick={() => startEdit(r)}>
                        ✏️ Edit
                      </button>
                      <button
                        className="btn btn-outline"
                        style={{ padding: '5px 10px', fontSize: '13px', color: '#c0392b', borderColor: '#c0392b' }}
                        onClick={() => handleDelete(r)}
                        disabled={deletingId === r.id}
                      >
                        {deletingId === r.id ? 'Deleting...' : '🗑️ Delete'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table></div>
        }
      </div>
      </div>

      {editingRow && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">
              <span className="modal-title">Edit Entry (ID: {editingRow.id})</span>
              <button className="modal-close" onClick={() => setEditingRow(null)}>×</button>
            </div>
            {editError && <div className="error-banner">{editError}</div>}
            <form onSubmit={handleEditSubmit}>
              <div className="form-row">
                <div className="form-group">
                  <label>Date *</label>
                  <input type="date" required value={editForm.entry_date} onChange={e => setEditVal('entry_date', e.target.value)} />
                </div>
                <div className="form-group">
                  <label>Machine *</label>
                  <select value={editForm.machine} onChange={e => setEditVal('machine', e.target.value)} required>
                    <option value="">Select machine</option>
                    {machineOptions.map(m => <option key={m} value={m}>{m}</option>)}
                  </select>
                </div>
              </div>
              <div className="form-row">
                <SuggestInput label="Job" name="job" field="job" required value={editForm.job} onChange={setEditVal} />
                <SuggestInput label="Description" name="description" field="description" value={editForm.description} onChange={setEditVal} />
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label>Pcs</label>
                  <input type="number" value={editForm.pcs} onChange={e => setEditVal('pcs', e.target.value)} />
                </div>
                <div className="form-group">
                  <label>Weight</label>
                  <input type="number" value={editForm.weight} onChange={e => setEditVal('weight', e.target.value)} />
                </div>
              </div>
              <div className="form-row">
                <SuggestInput label="Operator" name="operator" field="operator" required value={editForm.operator} onChange={setEditVal} />
                <SuggestInput label="Helper" name="helper" field="helper" value={editForm.helper} onChange={setEditVal} />
              </div>
              <div className="form-row">
                <SuggestInput label="Processed By" name="processed_by" field="processed_by" value={editForm.processed_by} onChange={setEditVal} />
                <div className="form-group">
                  <label>Shift *</label>
                  <select value={editForm.shift} onChange={e => setEditVal('shift', e.target.value)} required>
                    <option value="">Select shift</option>
                    <option value="Day">Day</option>
                    <option value="Night">Night</option>
                  </select>
                </div>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label>Wastage</label>
                  <input type="number" value={editForm.wastage} onChange={e => setEditVal('wastage', e.target.value)} />
                </div>
                <SuggestInput label="Invoice Number" name="invoice_number" field="invoice_number" value={editForm.invoice_number} onChange={setEditVal} />
              </div>
              <div className="btn-row" style={{ marginTop: '15px' }}>
                <button type="submit" className="btn btn-primary" disabled={editLoading}>
                  {editLoading ? 'Saving...' : 'Save Changes'}
                </button>
                <button type="button" className="btn btn-outline" onClick={() => setEditingRow(null)}>
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  )
}