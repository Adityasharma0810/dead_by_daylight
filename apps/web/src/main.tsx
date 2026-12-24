import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/barlow-condensed/latin-600.css'
import '@fontsource/barlow-condensed/latin-500.css'
import '@fontsource-variable/inter'
import './style.css'
import { App } from './App'
import { checkServer, resumeAfterReload } from './network'

void checkServer()
resumeAfterReload()

createRoot(document.getElementById('root')!).render(
  <StrictMode><App /></StrictMode>,
)
