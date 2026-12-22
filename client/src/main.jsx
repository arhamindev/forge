import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App.jsx'
import { BuildProvider } from './context/BuildContext.jsx'
import { AuthProvider } from './context/AuthContext.jsx'
import { CartProvider } from './context/CartContext.jsx'
import { AgentProvider } from './context/AgentContext.jsx'
import { CatalogProvider } from './context/CatalogContext.jsx'
import './index.css'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <CatalogProvider>
        <BuildProvider>
          <AuthProvider>
            <CartProvider>
              <AgentProvider>
                <App />
              </AgentProvider>
            </CartProvider>
          </AuthProvider>
        </BuildProvider>
      </CatalogProvider>
    </BrowserRouter>
  </StrictMode>,
)
