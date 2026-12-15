import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';

interface ErrorBoundaryState {
  hasError: boolean;
  error?: Error;
}

class ErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('[KDS ErrorBoundary caught runtime error]:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{
          minHeight: '100vh',
          backgroundColor: '#4A0A12',
          color: '#FFF5F5',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '24px',
          textAlign: 'center',
          fontFamily: 'sans-serif'
        }}>
          <h2 style={{ fontSize: '20px', fontWeight: 'bold', marginBottom: '8px' }}>Vinewood Chef KDS</h2>
          <p style={{ fontSize: '13px', opacity: 0.8, marginBottom: '16px', maxWidth: '320px' }}>
            A display error occurred. Tap below to reload the kitchen display.
          </p>
          <pre style={{
            fontSize: '11px',
            backgroundColor: 'rgba(0,0,0,0.5)',
            padding: '12px',
            borderRadius: '12px',
            maxWidth: '360px',
            overflowX: 'auto',
            marginBottom: '16px',
            color: '#FCA5A5'
          }}>
            {this.state.error?.message || 'Unknown runtime error'}
          </pre>
          <button
            onClick={() => window.location.reload()}
            style={{
              padding: '10px 20px',
              backgroundColor: '#84353F',
              color: '#fff',
              border: 'none',
              borderRadius: '12px',
              fontSize: '13px',
              fontWeight: 'bold',
              cursor: 'pointer'
            }}
          >
            Reload Application
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>
);
