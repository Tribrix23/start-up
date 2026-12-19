export default function FrameworkIcon({ id }: { id: string }) {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    {id === "react" && <><circle cx="12" cy="12" r="2" fill="#087ea4" />{[0,60,120].map(angle => <ellipse key={angle} cx="12" cy="12" rx="9" ry="3.6" transform={`rotate(${angle} 12 12)`} stroke="#087ea4" strokeWidth="1.4" />)}</>}
    {id === "nextjs" && <><circle cx="12" cy="12" r="9.5" fill="#111827" /><path d="M9 16V8l7.5 9.5M15 8v5" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" /></>}
    {id === "vue" && <><path d="M3 5h5l4 7 4-7h5L12 20z" fill="#41b883" /><path d="M7.5 5H11l1 2 1-2h3.5L12 12.8z" fill="#35495e" /></>}
    {id === "vite" && <><path d="M12 20 4 6l8 2.5L20 6z" fill="#646cff" /><path d="m13.5 4-4 7.5h3L11 16.5l5.5-7H13z" fill="#ffca28" /></>}
    {id === "svelte" && <path d="M16.5 6.2c-1.7-1.8-4.7-1.9-6.7-.4L7.2 7.8c-1.8 1.4-2.2 4-.8 5.7.6.7 1.4 1.2 2.3 1.4l-1.2.9c-1.5 1.2-1.7 3.4-.5 4.8 1.3 1.5 3.7 1.7 5.3.4l3.5-2.8c1.8-1.4 2.2-4 .8-5.7" stroke="#ff3e00" strokeWidth="2" strokeLinecap="round" />}
    {id === "kotlin" && <><path d="M5 4h14l-7 8 7 8H5z" fill="#7f52ff" /><path d="M5 4h8l-8 8z" fill="#e44857" /></>}
    {id === "expo" && <path d="m12 5 7 13h-3l-4-7.5L8 18H5z" fill="#111827" />}
    {id === "flutter" && <><path d="m14 3-9 9 3 3L20 3z" fill="#54c5f8" /><path d="m14 11-4.5 4.5L14 20h6l-4.5-4.5L20 11z" fill="#01579b" /></>}
    {id === "swift" && <><rect x="3" y="3" width="18" height="18" rx="4" fill="#f05138" /><path d="M16.5 14.5c-1 1.7-3.5 2.5-6 1.5-2-.8-3.5-2.5-4-4.5 2 1.5 4 1.7 5.7 1-1.7-1.7-3-3.7-3.4-5.5 2 1.6 3.8 3.1 5.2 4.2.3-1.4.1-2.9-.6-4.2 2.1 1.5 3.6 4.5 3.1 7.5" fill="#fff" /></>}
    {id === "django" && <><rect x="3" y="4" width="18" height="16" rx="3" fill="#092e20" /><text x="6.5" y="15" fontSize="9" fontWeight="600" fill="#fff">dj</text></>}
  </svg>;
}
