import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

// Note: no StrictMode — its dev double-mount would spawn two Claude
// subprocesses per session open. Real effects run once here.
createRoot(document.getElementById('root')!).render(<App />)
