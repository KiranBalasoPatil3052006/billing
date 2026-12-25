export type AsyncStatus = 'idle' | 'loading' | 'success' | 'error'

export interface AsyncState<T> {
  status: AsyncStatus
  data: T | null
  error: string | null
}

export function createAsyncState<T>(): AsyncState<T> {
  return { status: 'idle', data: null, error: null }
}

export const asyncState = {
  idle: <T>(): AsyncState<T> => createAsyncState<T>(),
  loading: <T>(data: T | null = null): AsyncState<T> => ({ status: 'loading', data, error: null }),
  success: <T>(data: T): AsyncState<T> => ({ status: 'success', data, error: null }),
  error: <T>(message: string, data: T | null = null): AsyncState<T> => ({ status: 'error', data, error: message }),
}
