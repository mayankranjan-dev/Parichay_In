import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Workspace } from './account/Workspace'
import '@fontsource-variable/manrope/wght.css'
import '@fontsource/noto-sans/latin-400.css'
import '@fontsource/noto-sans-devanagari/400.css'
import './styles.css'

const root = document.getElementById('root')
if (!root) throw new Error('The application root is missing.')

createRoot(root).render(
  <StrictMode>
    <Workspace />
  </StrictMode>,
)
