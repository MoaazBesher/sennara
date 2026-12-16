import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { applyLang, getLang } from './i18n/index.js'
import { applyTheme, getTheme } from './lib/theme.js'

applyLang(getLang())
applyTheme(getTheme())

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
