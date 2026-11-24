import { Component, ErrorInfo, ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error?: Error;
}

export default class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('STAER UI Uncaught Error:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            height: '100vh',
            width: '100vw',
            backgroundColor: '#090c15',
            color: '#f4f4f6',
            fontFamily: 'Satoshi, sans-serif',
            padding: 24,
            textAlign: 'center',
            boxSizing: 'border-box'
          }}
        >
          <div
            style={{
              padding: '28px 36px',
              borderRadius: 16,
              background: 'rgba(13, 17, 28, 0.9)',
              border: '1px solid rgba(255, 255, 255, 0.1)',
              backdropFilter: 'blur(16px)',
              maxWidth: 520,
              boxShadow: '0 20px 40px rgba(0, 0, 0, 0.6)'
            }}
          >
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: 48,
                height: 48,
                borderRadius: '50%',
                backgroundColor: 'rgba(239, 68, 68, 0.15)',
                color: '#ef4444',
                fontSize: '1.4rem',
                marginBottom: 16
              }}
            >
              ⚠
            </div>
            <h2 style={{ margin: '0 0 8px 0', fontSize: '1.25rem', fontWeight: 700, letterSpacing: '-0.02em' }}>
              Recuperação do Radar STAER
            </h2>
            <p style={{ margin: '0 0 16px 0', fontSize: '0.85rem', color: '#9da3ae', lineHeight: 1.5 }}>
              Ocorreu uma exceção inesperada no motor de renderização. O sistema de proteção conteve o erro para evitar o fecho da aplicação.
            </p>
            {this.state.error && (
              <pre
                style={{
                  background: 'rgba(0, 0, 0, 0.4)',
                  padding: '10px 14px',
                  borderRadius: 8,
                  fontSize: '0.75rem',
                  color: '#f87171',
                  textAlign: 'left',
                  overflowX: 'auto',
                  margin: '0 0 20px 0',
                  fontFamily: 'monospace'
                }}
              >
                {this.state.error.message}
              </pre>
            )}
            <button
              onClick={() => {
                this.setState({ hasError: false });
                window.location.reload();
              }}
              style={{
                background: '#38bdf8',
                color: '#090c15',
                border: 'none',
                padding: '10px 20px',
                borderRadius: 8,
                fontWeight: 600,
                fontSize: '0.85rem',
                cursor: 'pointer',
                transition: 'opacity 0.2s'
              }}
            >
              Reiniciar Radar
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
