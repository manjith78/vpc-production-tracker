import { useState, useEffect, useRef } from 'react'
import { apiSuggestions } from '../api'

// In-memory cache shared across every SuggestInput on the page, keyed by
// field name, so switching between Add Entry / Edit forms (or having
// several fields of the same type on one page) doesn't refetch each time.
const cache = {}

function useFieldValues(field) {
  const [values, setValues] = useState(cache[field] || [])

  useEffect(() => {
    if (cache[field]) return
    apiSuggestions(field)
      .then(r => {
        cache[field] = r.data.values || []
        setValues(cache[field])
      })
      .catch(() => { })
  }, [field])

  return values
}

export default function SuggestInput({ label, name, field, required = false, value, onChange, placeholder }) {
  const allValues = useFieldValues(field)
  const [open, setOpen] = useState(false)
  const [highlight, setHighlight] = useState(-1)
  const wrapRef = useRef(null)

  const term = (value || '').toLowerCase().trim()
  const matches = (term
    ? allValues.filter(v => v.toLowerCase().includes(term))
    : allValues
  ).slice(0, 8)

  const pick = (v) => {
    onChange(name, v)
    setOpen(false)
    setHighlight(-1)
  }

  const handleKeyDown = (e) => {
    if (!open || matches.length === 0) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setHighlight(h => (h + 1) % matches.length)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setHighlight(h => (h - 1 + matches.length) % matches.length)
    } else if (e.key === 'Enter' && highlight >= 0) {
      e.preventDefault()
      pick(matches[highlight])
    } else if (e.key === 'Escape') {
      setOpen(false)
      setHighlight(-1)
    }
  }

  return (
    <div className="form-group suggest-wrap" ref={wrapRef}>
      <label>{label}{required && ' *'}</label>
      <input
        type="text"
        value={value}
        placeholder={placeholder}
        onChange={e => { onChange(name, e.target.value); setOpen(true); setHighlight(-1) }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        onKeyDown={handleKeyDown}
        autoComplete="off"
      />
      {open && matches.length > 0 && (
        <div className="suggest-dropdown">
          {matches.map((v, i) => (
            <div
              key={v}
              className={'suggest-item' + (i === highlight ? ' active' : '')}
              onMouseDown={() => pick(v)}
              onMouseEnter={() => setHighlight(i)}
            >
              {v}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
