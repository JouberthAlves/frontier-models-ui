import './styles/base.css';
import './styles/home.css';
import './styles/places.css';
import './styles/track.css';
import { createRoot } from 'react-dom/client';
import App from './App';
import { I18nProvider } from './i18n/i18n';

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root');

// No StrictMode: its second mount would play the entry and create the WebGL studio twice.
createRoot(root).render(
  <I18nProvider>
    <App />
  </I18nProvider>
);
