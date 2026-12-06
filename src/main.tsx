import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { App } from './App'
import { SessaoProvider } from './auth/SessaoProvider'
import './index.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <SessaoProvider>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </SessaoProvider>
  </StrictMode>,
)
