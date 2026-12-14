import { NavLink, Outlet } from 'react-router-dom'
import { Gift, LayoutDashboard, LogOut, Package, ScrollText, Users } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { logAction } from '../lib/audit'
import { ThemeToggle } from '../lib/theme'
import { useAuth } from '../lib/auth'
import { DataProvider } from '../lib/data'

const links = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/tracker', label: 'Tracker', icon: Gift },
  { to: '/inventory', label: 'Inventory', icon: Package },
  { to: '/beneficiaries', label: 'People', icon: Users },
  { to: '/logs', label: 'Logs', icon: ScrollText },
]

export default function Layout() {
  const { session } = useAuth()
  const name = (session?.user.user_metadata?.username as string | undefined) ?? session?.user.email ?? ''

  async function logout() {
    await logAction('LOGOUT', 'User logged out')
    await supabase.auth.signOut()
  }

  return (
    <div className="min-h-dvh pb-[calc(4rem+env(safe-area-inset-bottom))] md:pb-0">
      {/* Top bar */}
      <header className="sticky top-0 z-30 border-b border-gold-400/50 bg-amber-50/90 pt-[env(safe-area-inset-top)] backdrop-blur dark:border-slate-700 dark:bg-slate-900/90">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4">
          <span className="text-lg font-bold text-crimson-600 dark:text-amber-warm">🧧 Angbao Tracker</span>

          {/* Desktop nav */}
          <nav className="ml-4 hidden flex-1 items-center gap-1 md:flex">
            {links.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                className={({ isActive }) =>
                  `flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                    isActive
                      ? 'bg-crimson-600 text-white dark:bg-amber-warm dark:text-slate-900'
                      : 'hover:bg-black/10 dark:hover:bg-white/10'
                  }`
                }
              >
                <Icon size={16} /> {label}
              </NavLink>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-1 md:ml-0">
            {name && <span className="mr-1 hidden max-w-32 truncate text-sm opacity-70 lg:inline">{name}</span>}
            <ThemeToggle />
            <button
              className="flex items-center gap-1 rounded-lg p-2 text-sm hover:bg-black/10 dark:hover:bg-white/10"
              onClick={logout}
              aria-label="Log out"
              title="Log out"
            >
              <LogOut size={20} />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl p-4">
        <DataProvider>
          <Outlet />
        </DataProvider>
      </main>

      {/* Mobile bottom tab bar */}
      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-gold-400/50 bg-amber-50 pb-[env(safe-area-inset-bottom)] dark:border-slate-700 dark:bg-slate-900 md:hidden">
        {links.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              `flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium ${
                isActive ? 'text-crimson-600 dark:text-amber-warm' : 'opacity-70'
              }`
            }
          >
            <Icon size={20} />
            {label}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
