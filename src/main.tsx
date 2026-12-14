import { StrictMode, Suspense, lazy } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import './index.css'
import { AuthProvider, useAuth } from './lib/auth'
import { ThemeProvider } from './lib/theme'
import { ForgotPassword, Login, Register, ResetPassword } from './pages/AuthPages'
import Layout from './components/Layout'
const DashboardPage = lazy(() => import('./pages/DashboardPage'))
const TrackerPage = lazy(() => import('./pages/TrackerPage'))
const InventoryPage = lazy(() => import('./pages/InventoryPage'))
const BeneficiariesPage = lazy(() => import('./pages/BeneficiariesPage'))
const LogsBackupPage = lazy(() => import('./pages/LogsBackupPage'))

function Protected({ children }: { children: React.ReactNode }) {
  const { session, loading, recovery } = useAuth()
  if (loading) return null
  if (recovery) return <Navigate to="/reset-password" replace />
  return session ? <>{children}</> : <Navigate to="/login" replace />
}

function Public({ children }: { children: React.ReactNode }) {
  const { session, loading } = useAuth()
  if (loading) return null
  return session ? <Navigate to="/" replace /> : <>{children}</>
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <Suspense fallback={null}>
          <Routes>
            <Route path="/login" element={<Public><Login /></Public>} />
            <Route path="/register" element={<Public><Register /></Public>} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route element={<Protected><Layout /></Protected>}>
              <Route path="/" element={<DashboardPage />} />
              <Route path="/tracker" element={<TrackerPage />} />
              <Route path="/inventory" element={<InventoryPage />} />
              <Route path="/beneficiaries" element={<BeneficiariesPage />} />
              <Route path="/logs" element={<LogsBackupPage />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          </Suspense>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  </StrictMode>,
)
