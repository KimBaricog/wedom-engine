import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import './App.css'
import { startCloud } from './cloud/cloud.js'
import { isMobileDevice } from './device.js'
import MobileNotice from './MobileNotice.jsx'

// The editor is for computers only: phones and tablets get a notice instead (see device.js).
const mobile = isMobileDevice()
if (!mobile) startCloud() // signs in again if a session is saved (and finishes a Google sign-in)

createRoot(document.getElementById('root')).render(mobile ? <MobileNotice /> : <App />)
