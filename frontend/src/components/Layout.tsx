import { Link, Outlet, useLocation } from 'react-router-dom'
import CampusNav from './CampusNav'

export default function Layout() {
  const { pathname } = useLocation()
  const home = /^\/(dashboard|calendar)\/?$/i.test(pathname)
  return (
    <div className={'portal min-h-dvh px-2.5 pt-3.5 sm:px-6 sm:pt-5' + (home ? ' portal-home' : '')}>
      <div className="mx-auto max-w-6xl">
        <CampusNav />
        <main
          id="main"
          className={home ? '' : 'glass-surface mt-10 rounded-3xl p-4 sm:p-8'}
        >
          <Outlet />
        </main>
        <footer className="py-8 pb-24 text-center text-xs text-slate-700 md:pb-8 [@media(max-height:460px)]:pb-8">
          UKHConnect · Student prototype ·{' '}
          <Link className="underline" to="/about">
            About this project
          </Link>
        </footer>
      </div>
    </div>
  )
}
