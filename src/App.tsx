import { Routes, Route } from 'react-router'
import Home from './pages/Home'
import ExtractPage from './pages/ExtractPage'
import RQFPage from './pages/RQFPage'
import HistoryPage from './pages/HistoryPage'
import Login from "./pages/Login"
import NotFound from "./pages/NotFound"

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/extract" element={<ExtractPage />} />
      <Route path="/rqf" element={<RQFPage />} />
      <Route path="/history" element={<HistoryPage />} />
      <Route path="/login" element={<Login />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  )
}
