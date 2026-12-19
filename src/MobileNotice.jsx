import { Monitor } from 'lucide-react'
import Logo from './Logo.jsx'

// Shown instead of the editor on phones and tablets (see device.js).
export default function MobileNotice() {
  return (
    <main className="mobile-notice">
      <Logo size={56} />
      <h1>Wedom Engine</h1>
      <Monitor size={40} aria-hidden="true" className="mobile-notice-icon" />
      <p><b>Wedom Engine works on a computer only.</b></p>
      <p>Making games needs a keyboard and a mouse. Open this page on a laptop or desktop computer.</p>
    </main>
  )
}
