import { createRoot } from 'react-dom/client'
import '@fontsource/ibm-plex-mono/latin-500.css'
import './styles/studio.css'
import { App } from './app/App'
createRoot(document.getElementById('root')!).render(<App />)
