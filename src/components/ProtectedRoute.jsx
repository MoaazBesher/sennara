import { Navigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

export default function ProtectedRoute({ children, allow }) {
  const { user, profile, role, loading } = useAuth()

  if (loading) {
    return (
      <main className="mx-auto w-full max-w-[680px] px-4 py-6 md:px-6">
        <div className="flex flex-col gap-4">
          <div className="h-8 w-40 rounded-xl bg-skeleton animate-pulse" />
          <div className="h-24 w-full rounded-2xl bg-skeleton animate-pulse" />
        </div>
      </main>
    )
  }

  // Treat a missing profile as unauthenticated so a user without a loaded role never slips past role guards.
  if (!user || !profile) {
    return <Navigate to="/login" replace />
  }

  if (allow && role !== allow) {
    return <Navigate to={role === 'student' ? '/cases' : '/dashboard'} replace />
  }

  return children
}
