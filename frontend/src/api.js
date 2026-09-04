import axios from 'axios'

const BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api';

function getToken() {
  return localStorage.getItem('vpc_token') || ''
}

function headers() {
  return { Authorization: `Bearer ${getToken()}` }
}

function handle401(err) {
  if (err.response && err.response.status === 401) {
    localStorage.clear()
    window.location.href = '/login'
  }
  throw err
}

export const apiLogin = (username, password) =>
  axios.post(`${BASE}/login`, { username, password })

export const apiDashboard = () =>
  axios.get(`${BASE}/dashboard`, { headers: headers() }).catch(handle401)

export const apiGetEntries = () =>
  axios.get(`${BASE}/entries`, { headers: headers() }).catch(handle401)

export const apiAddEntry = (data) =>
  axios.post(`${BASE}/entries`, data, { headers: headers() }).catch(handle401)

export const apiUpdateEntry = (id, data) =>
  axios.put(`${BASE}/entries/${id}`, data, { headers: headers() }).catch(handle401)

export const apiDeleteEntry = (id) =>
  axios.delete(`${BASE}/entries/${id}`, { headers: headers() }).catch(handle401)

export const apiAddEntriesBulk = (data) =>
  axios.post(`${BASE}/entries/bulk`, data, { headers: headers() }).catch(handle401)

export const apiSearch = (field, name) =>
  axios.get(`${BASE}/search/${field}`, {
    headers: headers(),
    params: field === 'date' ? { date: name } : { name }
  }).catch(handle401)

export const apiJobs = () =>
  axios.get(`${BASE}/jobs`, { headers: headers() }).catch(handle401)

export const apiChangePassword = (data) =>
  axios.post(`${BASE}/change-password`, data, { headers: headers() }).catch(handle401)

export const apiForgotVerify = (username, security_answer) =>
  axios.post(`${BASE}/forgot-password/verify`, { username, security_answer })

export const apiForgotReset = (reset_token, new_password, confirm_password) =>
  axios.post(`${BASE}/forgot-password/reset`, { reset_token, new_password, confirm_password })

// ── SUGGESTIONS (frequent values, tally-style) ─────────────────
export const apiSuggestions = (field) =>
  axios.get(`${BASE}/suggestions/${field}`, { headers: headers() }).catch(handle401)

// ── MACHINES ────────────────────────────────────────────────────
export const apiMachines = () =>
  axios.get(`${BASE}/machines`, { headers: headers() }).catch(handle401)

export const apiAddMachine = (name) =>
  axios.post(`${BASE}/machines`, { name }, { headers: headers() }).catch(handle401)

export const apiDeleteMachine = (id) =>
  axios.delete(`${BASE}/machines/${id}`, { headers: headers() }).catch(handle401)
