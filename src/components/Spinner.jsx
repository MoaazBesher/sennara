import { Loader2 } from 'lucide-react'

export default function Spinner({ size = 16 }) {
  return (
    <Loader2
      size={size}
      strokeWidth={1.75}
      aria-hidden="true"
      className="animate-spin motion-reduce:animate-none"
    />
  )
}
