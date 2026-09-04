import { useState, useEffect } from 'react'
import Navbar from '../components/Navbar'
import SuggestInput from '../components/SuggestInput'
import { apiAddEntry, apiAddEntriesBulk, apiMachines } from '../api'
import * as XLSX from 'xlsx'

const today = () => new Date().toISOString().split('T')[0]

function Field({ label, name, type = 'text', required = false, value, onChange }) {
  return (
    <div className="form-group">
      <label>{label}{required && ' *'}</label>
      <input type={type} value={value} onChange={e => onChange(name, e.target.value)} />
    </div>
  )
}

export default function AddEntry() {
  const [machines, setMachines] = useState([])
  const [form, setForm] = useState({
    invoice_number: '', entry_date: today(), machine: '', job: '',
    description: '', pcs: '', weight: '', operator: '', helper: '',
    processed_by: '', shift: '', wastage: ''
  })
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)
  const [loading, setLoading] = useState(false)

  const [uploadError, setUploadError] = useState('')
  const [uploadSuccess, setUploadSuccess] = useState('')
  const [uploadWarnings, setUploadWarnings] = useState([])
  const [uploadLoading, setUploadLoading] = useState(false)

  useEffect(() => {
    apiMachines().then(r => setMachines(r.data.machines)).catch(() => { })
  }, [])

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError(''); setSuccess(false)
    if (!form.entry_date || !form.machine || !form.job || !form.operator || !form.shift) {
      setError('Please fill all required fields.')
      return
    }
    setLoading(true)
    try {
      await apiAddEntry(form)
      setSuccess(true)
      setForm({
        invoice_number: '', entry_date: today(), machine: '', job: '',
        description: '', pcs: '', weight: '', operator: '', helper: '',
        processed_by: '', shift: '', wastage: ''
      })
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to save entry.')
    } finally { setLoading(false) }
  }

  const formatDate = (val) => {
    if (val === undefined || val === null || val === '') return today();
    if (val instanceof Date && !isNaN(val.getTime())) {
      const y = val.getFullYear();
      const m = String(val.getMonth() + 1).padStart(2, '0');
      const d = String(val.getDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }
    // Handle Excel serial date numbers (e.g. 45678)
    if (typeof val === 'number') {
      const parsed = XLSX.SSF.parse_date_code(val);
      if (parsed) {
        const y = parsed.y, m = String(parsed.m).padStart(2, '0'), d = String(parsed.d).padStart(2, '0');
        return `${y}-${m}-${d}`;
      }
    }
    // Try common string formats: DD-MM-YYYY, DD/MM/YYYY, YYYY-MM-DD
    const str = String(val).trim();
    const dmy = str.match(/^(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})$/);
    if (dmy) {
      const [, d, m, y] = dmy;
      return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
    }
    const ymd = str.match(/^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})$/);
    if (ymd) {
      const [, y, m, d] = ymd;
      return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
    }
    const parsed = new Date(str);
    if (!isNaN(parsed.getTime())) {
      const y = parsed.getFullYear();
      const m = String(parsed.getMonth() + 1).padStart(2, '0');
      const d = String(parsed.getDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }
    return null; // unparseable — flagged as invalid below
  }

  const toNumber = (val) => {
    if (val === '' || val === undefined || val === null) return null;
    const cleaned = String(val).replace(/,/g, '').trim();
    const n = parseFloat(cleaned);
    return isNaN(n) ? null : n;
  }

  const getVal = (row, possibleHeaders) => {
    const possibleNormalized = possibleHeaders.map(h => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
    const key = Object.keys(row).find(k => {
      const normK = k.toLowerCase().replace(/[^a-z0-9]/g, '');
      return possibleNormalized.includes(normK);
    });
    return key !== undefined ? row[key] : '';
  };

  const handleExcelUpload = (e) => {
    const file = e.target.files[0]
    if (!file) return
    setUploadError(''); setUploadSuccess(''); setUploadWarnings([]); setUploadLoading(true)
    const reader = new FileReader()
    reader.onload = async (evt) => {
      try {
        const data = evt.target.result
        const workbook = XLSX.read(data, { type: 'array', cellDates: true })
        const sheetName = workbook.SheetNames[0]
        const sheet = workbook.Sheets[sheetName]
        const json = XLSX.utils.sheet_to_json(sheet, { defval: '' })

        if (json.length === 0) {
          throw new Error('The Excel file is empty.')
        }

        const validEntries = []
        const warnings = []

        json.forEach((row, idx) => {
          const rowNum = idx + 2 // account for header row, 1-indexed
          const rawDate = getVal(row, ['Date', 'Entry Date'])
          const parsedDate = formatDate(rawDate)

          const machine = String(getVal(row, ['Machine'])).trim()
          const job = String(getVal(row, ['Job'])).trim()
          const operator = String(getVal(row, ['Operator'])).trim()

          // Skip fully blank rows silently (common at end of sheet)
          if (!machine && !job && !operator && !rawDate) return

          const rowWarnings = []
          if (!parsedDate) rowWarnings.push('unrecognized date format')
          if (!machine) rowWarnings.push('missing Machine')
          if (!job) rowWarnings.push('missing Job')
          if (!operator) rowWarnings.push('missing Operator')

          const pcsRaw = getVal(row, ['Pcs', 'Pieces'])
          const weightRaw = getVal(row, ['Weight'])
          const wastageRaw = getVal(row, ['Wastage'])

          if (pcsRaw !== '' && toNumber(pcsRaw) === null) rowWarnings.push('Pcs is not a valid number')
          if (weightRaw !== '' && toNumber(weightRaw) === null) rowWarnings.push('Weight is not a valid number')
          if (wastageRaw !== '' && toNumber(wastageRaw) === null) rowWarnings.push('Wastage is not a valid number')

          if (rowWarnings.length > 0) {
            warnings.push(`Row ${rowNum}: skipped — ${rowWarnings.join(', ')}`)
            return
          }

          validEntries.push({
            invoice_number: String(getVal(row, ['Invoice Number', 'Invoice No', 'Invoice'])).trim(),
            entry_date: parsedDate,
            machine,
            job,
            description: String(getVal(row, ['Description', 'Desc'])).trim(),
            pcs: pcsRaw !== '' ? toNumber(pcsRaw) : null,
            weight: weightRaw !== '' ? toNumber(weightRaw) : null,
            operator,
            helper: String(getVal(row, ['Helper'])).trim(),
            processed_by: String(getVal(row, ['Processed By', 'ProcessedBy'])).trim(),
            shift: String(getVal(row, ['Shift'])).trim(),
            wastage: wastageRaw !== '' ? toNumber(wastageRaw) : 0
          })
        })

        if (validEntries.length === 0) {
          throw new Error('No valid records found. Check that Machine, Job, and Operator columns are present and populated, and dates are in a recognizable format.')
        }

        await apiAddEntriesBulk(validEntries)
        setUploadSuccess(`Successfully imported ${validEntries.length} entries from Excel.`)
        setUploadWarnings(warnings)
      } catch (err) {
        setUploadError(err.response?.data?.error || err.message || 'Failed to import Excel file.')
      } finally {
        setUploadLoading(false)
        e.target.value = ''
      }
    }
    reader.onerror = () => {
      setUploadError('Error reading file.')
      setUploadLoading(false)
    }
    reader.readAsArrayBuffer(file)
  }

  return (
    <>
      <Navbar />
      <div className="container">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '10px' }}>
          <div>
            <div className="page-title">Add Entry</div>
            <div className="page-subtitle">Record today's production details</div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <button
              className="btn btn-outline"
              style={{ fontSize: '13px', padding: '8px 14px', whiteSpace: 'nowrap' }}
              onClick={() => document.getElementById('excel-file').click()}
              disabled={uploadLoading}
            >
              📊 {uploadLoading ? 'Processing...' : 'Upload Excel'}
            </button>
            <input type="file" id="excel-file" accept=".xlsx, .xls" style={{ display: 'none' }} onChange={handleExcelUpload} disabled={uploadLoading} />
            <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '4px', maxWidth: '220px' }}>
              Import multiple entries from .xlsx/.xls
            </div>
          </div>
        </div>

        {uploadSuccess && <div className="success-banner" style={{ marginTop: '12px' }}>{uploadSuccess}</div>}
        {uploadError && <div className="error-banner" style={{ marginTop: '12px' }}>{uploadError}</div>}
        {uploadWarnings.length > 0 && (
          <div className="error-banner" style={{ marginTop: '12px' }}>
            <strong>{uploadWarnings.length} row(s) skipped:</strong>
            <ul style={{ margin: '6px 0 0 18px' }}>
              {uploadWarnings.map((w, i) => <li key={i}>{w}</li>)}
            </ul>
          </div>
        )}

        <div className="card" style={{ marginTop: '20px' }}>
          <div style={{ fontSize: '15px', fontWeight: '600', marginBottom: '15px' }}>Manual Entry</div>
          {success && <div className="success-banner">Entry saved successfully.</div>}
          {error && <div className="error-banner">{error}</div>}
          <form onSubmit={handleSubmit}>
            <div className="form-row">
              <Field label="Date" name="entry_date" type="date" required value={form.entry_date} onChange={set} />
              <div className="form-group">
                <label>Machine *</label>
                <select value={form.machine} onChange={e => set('machine', e.target.value)} required>
                  <option value="">Select machine</option>
                  {machines.map(m => <option key={m.id} value={m.name}>{m.name}</option>)}
                </select>
              </div>
            </div>
            <div className="form-row">
              <SuggestInput label="Job" name="job" field="job" required value={form.job} onChange={set} />
              <SuggestInput label="Description" name="description" field="description" value={form.description} onChange={set} />
            </div>
            <div className="form-row">
              <Field label="Pcs" name="pcs" type="number" value={form.pcs} onChange={set} />
              <Field label="Weight" name="weight" type="number" value={form.weight} onChange={set} />
            </div>
            <div className="form-row">
              <SuggestInput label="Operator" name="operator" field="operator" required value={form.operator} onChange={set} />
              <SuggestInput label="Helper" name="helper" field="helper" value={form.helper} onChange={set} />
            </div>
            <div className="form-row">
              <SuggestInput label="Processed By" name="processed_by" field="processed_by" value={form.processed_by} onChange={set} />
              <div className="form-group">
                <label>Shift *</label>
                <select value={form.shift} onChange={e => set('shift', e.target.value)} required>
                  <option value="">Select shift</option>
                  <option value="Day">Day</option>
                  <option value="Night">Night</option>
                </select>
              </div>
            </div>
            <div className="form-row">
              <Field label="Wastage" name="wastage" type="number" value={form.wastage} onChange={set} />
              <SuggestInput label="Invoice Number" name="invoice_number" field="invoice_number" value={form.invoice_number} onChange={set} />
            </div>
            <button type="submit" className="btn btn-primary btn-full" style={{ marginTop: '8px' }} disabled={loading}>
              {loading ? 'Saving...' : 'Save Entry'}
            </button>
          </form>
        </div>
      </div>
    </>
  )
}
