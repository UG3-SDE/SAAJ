import { Link } from 'react-router-dom'

export default function CampusBrand() {
  return (
    <Link
      to="/"
      className="group flex min-w-0 items-center gap-2 rounded-xl py-1 pl-0.5 pr-1.5 transition-opacity hover:opacity-95 focus-visible:outline-white sm:gap-2.5 sm:pl-1 sm:pr-2"
      aria-label="UKHConnect Home"
    >
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-white/95 p-1 shadow-xs ring-1 ring-white/30 transition-transform duration-200 group-hover:scale-[1.03]">
        <img
          src="/ukh-logo.png"
          alt="University of Kurdistan Hewlêr Emblem"
          className="h-full w-auto object-contain"
        />
      </div>
      <span className="text-spatial truncate font-display text-[13px] font-semibold tracking-[-0.025em] text-white min-[360px]:text-[14px] sm:text-[15px]">
        UKHConnect
      </span>
    </Link>
  )
}
