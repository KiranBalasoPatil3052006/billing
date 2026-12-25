import React from 'react'
import { getErrorMessage } from '../shared/errors'

interface Props {
  children: React.ReactNode
}

interface State {
  error: Error | null
}

export default class ErrorBoundary extends React.Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  render() {
    if (!this.state.error) return this.props.children

    return (
      <div style={{ height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--background)', color: 'var(--foreground)', fontFamily: 'var(--font-sans)' }}>
        <div style={{ maxWidth: 440, padding: 32, textAlign: 'center' }}>
          <h1 style={{ margin: '0 0 8px', fontSize: 20 }}>Something went wrong</h1>
          <p style={{ margin: 0, color: 'var(--muted-foreground)', fontSize: 14 }}>{getErrorMessage(this.state.error)}</p>
          <button onClick={() => window.location.reload()} style={{ marginTop: 20, height: 34, padding: '0 14px', border: 'none', borderRadius: 6, background: 'var(--accent)', color: '#FFFFFF', cursor: 'pointer', fontFamily: 'inherit', fontWeight: 600 }}>
            Reload application
          </button>
        </div>
      </div>
    )
  }
}
