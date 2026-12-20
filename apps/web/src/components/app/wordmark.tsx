import logo from '@/logo.svg'

export function Wordmark() {
  return (
    <span className="inline-flex items-center gap-2.5 text-[25px] font-extrabold tracking-[-.055em]">
      <img
        src={logo}
        alt=""
        width={34}
        height={34}
        className="rounded-[10px]"
      />
      Todo
    </span>
  )
}
