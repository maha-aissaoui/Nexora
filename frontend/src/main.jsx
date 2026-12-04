import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import '@fontsource-variable/inter';
import './styles/tokens.css';
import './styles/app.css';
import App from './App.jsx';
import { MonitoringProvider } from './context/MonitoringContext.jsx';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <MonitoringProvider>
        <App />
      </MonitoringProvider>
    </BrowserRouter>
  </StrictMode>,
);
