import { NavLink, Outlet } from 'react-router-dom'
import { LogOut } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { logAction } from '../lib/audit'
import { ThemeToggle } from '../lib/theme'

const links = [
  { to: '/', label: 'Dashboard' },
  { to: '/tracker', label: 'Tracker' },
  { to: '/inventory', label: 'Inventory' },
  { to: '/beneficiaries', label: 'Beneficiaries' },
  { to: '/logs', label: 'Logs & Backup' },
]

export default function Layout() {
  async function logout() {
    await logAction('LOGOUT', 'User logged out')
    await supabase.auth.signOut()
  }
  return (
    <div className="mx-auto max-w-6xl space-y-4 p-4">
      <header className="flex flex-wrap items-center gap-2">
        <h1 className="mr-4 text-xl font-bold text-crimson-600 dark:text-amber-warm">🧧 Angbao Tracker</h1>
        <nav className="flex flex-1 flex-wrap gap-1">
          {links.map((l) => (
            <NavLink
              key={l.to}
              to={l.to}
              end={l.to === '/'}
              className={({ isActive }) =>
                `rounded-lg px-3 py-1.5 text-sm font-medium ${
                  isActive
                    ? 'bg-crimson-600 text-white dark:bg-amber-warm dark:text-slate-900'
                    : 'hover:bg-black/10 dark:hover:bg-white/10'
                }`
              }
            >
              {l.label}
            </NavLink>
          ))}
        </nav>
        <ThemeToggle />
        <button className="rounded-lg p-2 hover:bg-black/10 dark:hover:bg-white/10" onClick={logout} aria-label="Log out" title="Log out">
          <LogOut size={20} />
        </button>
      </header>
      <Outlet />
    </div>
  )
}
