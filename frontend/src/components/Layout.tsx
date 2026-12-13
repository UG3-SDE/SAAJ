import { Link, Outlet, useLocation } from 'react-router-dom'
import CampusNav from './CampusNav'

export default function Layout() {
  const { pathname } = useLocation()
  const home = /^\/(dashboard|calendar|schedules|clubs|study-groups)\/?$/i.test(pathname)
  return (
    <div className={'portal min-h-dvh px-2.5 pt-3.5 sm:px-6 sm:pt-5' + (home ? ' portal-home' : '')}>
      <div className="mx-auto max-w-6xl">
        <CampusNav />
        <main
          id="main"
          className={home ? '' : 'glass-surface mt-8 rounded-[26px] p-4 sm:p-8'}
        >
          <Outlet />
        </main>
        <footer className="mt-10 border-t border-slate-900/[0.07] py-7 pb-24 text-center text-xs text-slate-500 md:pb-8 [@media(max-height:460px)]:pb-8">
          <span className="font-medium text-slate-700">UKHConnect</span> · University of Kurdistan
          Hewlêr ·{' '}
          <Link className="font-medium text-slate-700 underline underline-offset-2 hover:text-navy-950" to="/about">
            About this project
          </Link>
        </footer>
      </div>
    </div>
  )
}
