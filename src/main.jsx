import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import './App.css'
import { startCloud } from './cloud/cloud.js'

startCloud() // signs in again if a session is saved (and finishes a Google sign-in)

createRoot(document.getElementById('root')).render(<App />)
