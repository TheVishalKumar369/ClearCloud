import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import {DocsPage} from './components/DocsPage';
import {ErrorBoundary} from './components/ErrorBoundary';
import './index.css';

const pathname = window.location.pathname.toLowerCase();
const isDocsRoute = pathname === '/docs' || pathname.startsWith('/docs/');

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    {isDocsRoute ? <DocsPage /> : <App />}
  </ErrorBoundary>
);
