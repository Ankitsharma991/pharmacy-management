import { useState } from 'react'
import { Outlet } from 'react-router-dom'
import { Sidebar } from './Sidebar'
import { Topbar } from './Topbar'

export function AppLayout() {
  const [navOpen, setNavOpen] = useState(false)

  return (
    <div className="min-h-screen lg:pl-60 print:pl-0">
      <Sidebar open={navOpen} onClose={() => setNavOpen(false)} />
      <Topbar onMenuClick={() => setNavOpen(true)} />
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 print:max-w-none print:p-0">
        <Outlet />
      </main>
    </div>
  )
}
