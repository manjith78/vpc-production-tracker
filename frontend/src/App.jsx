import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import AddEntry from './pages/AddEntry'
import AllEntries from './pages/AllEntries'
import Search from './pages/Search'
import Jobs from './pages/Jobs'
import Machines from './pages/Machines'
import ChangePassword from './pages/ChangePassword'
import ForgotPassword from './pages/ForgotPassword'

function Protected({ children }) {
  const token = localStorage.getItem('vpc_token')
  return token ? children : <Navigate to="/login" replace />
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/" element={<Protected><Dashboard /></Protected>} />
        <Route path="/add" element={<Protected><AddEntry /></Protected>} />
        <Route path="/entries" element={<Protected><AllEntries /></Protected>} />
        <Route path="/search/:field" element={<Protected><Search /></Protected>} />
        <Route path="/jobs" element={<Protected><Jobs /></Protected>} />
        <Route path="/machines" element={<Protected><Machines /></Protected>} />
        <Route path="/change-password" element={<Protected><ChangePassword /></Protected>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}