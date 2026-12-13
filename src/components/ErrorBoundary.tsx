import { Component, type ErrorInfo, type ReactNode } from 'react';
import { APP_CONFIG } from '../config';

type Props = { children: ReactNode };
type State = { error: Error | null };

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[Alpha Nichi Trainer]', error, info.componentStack);
  }

  private reload = () => {
    this.setState({ error: null });
    window.location.assign(window.location.pathname || '/');
  };

  render() {
    if (!this.state.error) return this.props.children;

    return (
      <div
        style={{
          minHeight: '100vh',
          display: 'grid',
          placeItems: 'center',
          padding: 24,
          background: 'var(--bg, #0b0d12)',
          color: 'var(--text, #f4f6fb)',
          fontFamily: 'system-ui, sans-serif',
        }}
      >
        <div style={{ maxWidth: 440, textAlign: 'center' }}>
          <p style={{ letterSpacing: '0.12em', fontSize: 11, opacity: 0.7 }}>ALPHA NICHI TELECOMS</p>
          <h1 style={{ fontSize: 22, margin: '8px 0 12px' }}>Something went wrong</h1>
          <p style={{ fontSize: 14, opacity: 0.8, lineHeight: 1.5 }}>
            The trainer hit an unexpected error. Your classroom data on this device is usually intact —
            reload to continue.
          </p>
          <pre
            style={{
              marginTop: 16,
              textAlign: 'left',
              fontSize: 11,
              padding: 12,
              borderRadius: 8,
              background: 'rgba(255,255,255,0.06)',
              overflow: 'auto',
              maxHeight: 120,
            }}
          >
            {this.state.error.message}
          </pre>
          <button
            type="button"
            onClick={this.reload}
            style={{
              marginTop: 20,
              padding: '10px 18px',
              borderRadius: 10,
              border: 'none',
              background: '#7e1fff',
              color: '#fff',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Reload trainer
          </button>
          <p style={{ marginTop: 16, fontSize: 11, opacity: 0.5 }}>
            {APP_CONFIG.name} · v{APP_CONFIG.version}
          </p>
        </div>
      </div>
    );
  }
}
