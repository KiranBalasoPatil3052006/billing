import type { SVGProps } from 'react'

type IconProps = SVGProps<SVGSVGElement> & { size?: number }

function BaseIcon({ size = 16, children, ...rest }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...rest}
    >
      {children}
    </svg>
  )
}

/** Simple geometric monochrome brand mark (replaces heavy colorful raster logo). */
export function BrandMark({ size = 20, ...rest }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...rest}
    >
      <rect x="3" y="4" width="18" height="16" rx="3" />
      <path d="M7.5 16V8l4.5 5 4.5-5v8" />
    </svg>
  )
}

export const IconDashboard = (p: IconProps) => (
  <BaseIcon {...p}><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></BaseIcon>
)

export const IconInvoice = (p: IconProps) => (
  <BaseIcon {...p}><path d="M6 2h9l5 5v15l-3-2-3 2-3-2-3 2-2-1.5V2z" /><path d="M9 9h6M9 13h6M9 17h4" /></BaseIcon>
)

export const IconBox = (p: IconProps) => (
  <BaseIcon {...p}><path d="M21 8l-9-5-9 5v8l9 5 9-5V8z" /><path d="M3 8l9 5 9-5M12 13v8" /></BaseIcon>
)

export const IconCart = (p: IconProps) => (
  <BaseIcon {...p}><circle cx="9" cy="20" r="1.5" /><circle cx="18" cy="20" r="1.5" /><path d="M3 4h2l2.4 11h11l2-8H6" /></BaseIcon>
)

export const IconUsers = (p: IconProps) => (
  <BaseIcon {...p}><circle cx="9" cy="8" r="3.5" /><path d="M2.5 19c0-3 3-5 6.5-5s6.5 2 6.5 5" /><path d="M16 5a3 3 0 0 1 0 6M21.5 19c0-2.5-2-4.2-4.5-4.7" /></BaseIcon>
)

export const IconUser = (p: IconProps) => (
  <BaseIcon {...p}><circle cx="12" cy="8" r="3.5" /><path d="M5 20c0-3.5 3-6 7-6s7 2.5 7 6" /></BaseIcon>
)

export const IconFactory = (p: IconProps) => (
  <BaseIcon {...p}><path d="M3 21V9l6 4V9l6 4V5h6v16H3z" /><path d="M8 17h2M13 17h2" /></BaseIcon>
)

export const IconLedger = (p: IconProps) => (
  <BaseIcon {...p}><path d="M4 19V5a2 2 0 0 1 2-2h12a1 1 0 0 1 1 1v16H6a2 2 0 0 1-2-2z" /><path d="M8 7h8M8 11h8M8 15h5" /></BaseIcon>
)

export const IconChart = (p: IconProps) => (
  <BaseIcon {...p}><path d="M3 20h18" /><path d="M6 16v-5M12 16V7M18 16v-8" /></BaseIcon>
)

export const IconTrendUp = (p: IconProps) => (
  <BaseIcon {...p}><path d="M3 17l6-6 4 4 8-8" /><path d="M16 7h5v5" /></BaseIcon>
)

export const IconBriefcase = (p: IconProps) => (
  <BaseIcon {...p}><rect x="3" y="7" width="18" height="13" rx="2" /><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18" /></BaseIcon>
)

export const IconSettings = (p: IconProps) => (
  <BaseIcon {...p}><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3h.1a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8v.1a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1z" /></BaseIcon>
)

export const IconLogout = (p: IconProps) => (
  <BaseIcon {...p}><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="M16 17l5-5-5-5M21 12H9" /></BaseIcon>
)

export const IconSearch = (p: IconProps) => (
  <BaseIcon {...p}><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></BaseIcon>
)

export const IconBell = (p: IconProps) => (
  <BaseIcon {...p}><path d="M18 8a6 6 0 1 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" /><path d="M10 20a2 2 0 0 0 4 0" /></BaseIcon>
)

export const IconCalendar = (p: IconProps) => (
  <BaseIcon {...p}><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M8 3v4M16 3v4M3 10h18" /></BaseIcon>
)

export const IconPlus = (p: IconProps) => (
  <BaseIcon {...p}><path d="M12 5v14M5 12h14" /></BaseIcon>
)

export const IconArrowDown = (p: IconProps) => (
  <BaseIcon {...p}><path d="M12 5v14M6 13l6 6 6-6" /></BaseIcon>
)

export const IconArrowUp = (p: IconProps) => (
  <BaseIcon {...p}><path d="M12 19V5M6 11l6-6 6 6" /></BaseIcon>
)

export const IconAdjust = (p: IconProps) => (
  <BaseIcon {...p}><path d="M4 7h10M18 7h2M4 17h4M12 17h8" /><circle cx="16" cy="7" r="2" /><circle cx="10" cy="17" r="2" /></BaseIcon>
)

export const IconPrinter = (p: IconProps) => (
  <BaseIcon {...p}><path d="M6 9V3h12v6" /><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" /><rect x="6" y="14" width="12" height="7" rx="1" /></BaseIcon>
)

export const IconDownload = (p: IconProps) => (
  <BaseIcon {...p}><path d="M12 4v12M7 11l5 5 5-5M4 20h16" /></BaseIcon>
)

export const IconUpload = (p: IconProps) => (
  <BaseIcon {...p}><path d="M12 16V4M7 9l5-5 5 5M4 20h16" /></BaseIcon>
)

export const IconAlert = (p: IconProps) => (
  <BaseIcon {...p}><path d="M12 3l10 18H2L12 3z" /><path d="M12 10v4M12 17h.01" /></BaseIcon>
)

export const IconCheck = (p: IconProps) => (
  <BaseIcon {...p}><path d="M5 13l4 4L19 7" /></BaseIcon>
)

export const IconInfo = (p: IconProps) => (
  <BaseIcon {...p}><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></BaseIcon>
)

export const IconClose = (p: IconProps) => (
  <BaseIcon {...p}><path d="M18 6L6 18M6 6l12 12" /></BaseIcon>
)

export const IconLock = (p: IconProps) => (
  <BaseIcon {...p}><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></BaseIcon>
)

export const IconClock = (p: IconProps) => (
  <BaseIcon {...p}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></BaseIcon>
)

export const IconRupee = (p: IconProps) => (
  <BaseIcon {...p}><path d="M6 4h12M6 9h12M14 4a4.5 4.5 0 0 1 0 9H8l7 7" /></BaseIcon>
)

export const IconArrowRight = (p: IconProps) => (
  <BaseIcon {...p}><path d="M5 12h14M13 6l6 6-6 6" /></BaseIcon>
)

export const IconEdit = (p: IconProps) => (
  <BaseIcon {...p}><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" /></BaseIcon>
)

export const IconScale = (p: IconProps) => (
  <BaseIcon {...p}><path d="M12 3v18M5 8h14M5 8l-2 6h4l-2-6zM19 8l-2 6h4l-2-6z" /><path d="M8 21h8" /></BaseIcon>
)
