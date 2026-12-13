import { Link } from 'react-router-dom'

export default function CampusBrand() {
  return (
    <Link
      to="/"
      className="group flex min-w-0 items-center gap-1.5 rounded-full py-1 pl-0.5 pr-1 transition-opacity hover:opacity-95 focus-visible:outline-white sm:gap-2.5 sm:pl-1 sm:pr-2.5"
      aria-label="UKHConnect Home"
    >
      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/95 p-1 shadow-2xs ring-1 ring-black/5 transition-transform duration-300 group-hover:scale-[1.03] sm:h-7.5 sm:w-7.5">
        <img
          src="/ukh-logo.png"
          alt="University of Kurdistan Hewlêr Emblem"
          className="h-full w-auto object-contain"
        />
      </div>
      <span className="text-spatial truncate text-[12px] font-semibold tracking-[-0.015em] text-white min-[360px]:text-[13.5px] sm:text-[15px]">
        UKHConnect
      </span>
    </Link>
  )
}
