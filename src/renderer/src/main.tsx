import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { APP_NAME } from '../../shared/edition'
import App from './App'
import { Crashed } from './components/Crashed'
import { Guard } from './components/Guard'
import './styles.css'

document.title = APP_NAME

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Guard fallback={() => <Crashed />}>
      <App />
    </Guard>
  </StrictMode>
)
