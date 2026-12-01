'use client'

import Link from 'next/link'
import Image from 'next/image'

export default function HomeLink() {
  return (
    <Link
      href="/"
      className="flex items-center"
    >
      <Image
        src="/HawkWatchLogo.png"
        alt="HawkWatch Logo"
        width={120}
        height={40}
        className="object-contain"
        priority
      />
    </Link>
  )
}
