const paths: Record<string, string> = {
  home: 'm3 10 9-7 9 7 M5 9v12h5v-7h4v7h5V9',
  plan: 'm3 7 9-4 9 4-9 4z M3 12l9 4 9-4 M3 17l9 4 9-4',
  discover: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18 M16 8l-3 5-5 3 3-5z',
  talk: 'M2 12h3l2-7 3 14 3-16 3 15 2-6h4',
  community:
    'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M2 21v-3a7 7 0 0 1 14 0v3z M17 4a4 4 0 0 1 0 8 M19 15a5 5 0 0 1 3 6',
  saved: 'M6 3h12v19l-6-4-6 4z',
  settings:
    'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8 M9 3h6l1 3 3 1 2 5-2 5-3 1-1 3H9l-1-3-3-1-2-5 2-5 3-1z',
  pin: 'M12 22s8-8 8-13a8 8 0 0 0-16 0c0 5 8 13 8 13 M12 6a3 3 0 1 0 0 6 3 3 0 0 0 0-6',
  calendar: 'M4 5h16v16H4z M8 2v6 M16 2v6 M4 11h16',
  navigate: 'm3 10 18-7-7 18-3-8z',
  translate:
    'M3 5h12 M9 2v3 M5 5c0 6 4 9 8 10 M13 5c0 6-4 9-9 11 M14 22l4-11 4 11 M16 18h4',
  user: 'M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8 M4 21a8 8 0 0 1 16 0',
  plus: 'M12 5v14 M5 12h14',
}
export function Icon({ name, size = 22 }: { name: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[name] ?? paths.discover} />
    </svg>
  )
}
