import { useCallback, useEffect, useRef, useState } from 'react';

export type AsyncState<T> = { status: 'loading' } | { status: 'error'; error: unknown } | { status: 'done'; data: T };

/** Exécute `fn` au montage et à chaque changement de `deps`, en ignorant les réponses d'une exécution périmée. */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]): [AsyncState<T>, () => void] {
  const [state, setState] = useState<AsyncState<T>>({ status: 'loading' });
  const run = useRef(0);
  const [nonce, setNonce] = useState(0);
  useEffect(() => {
    const id = ++run.current;
    setState({ status: 'loading' });
    fn().then(
      (data) => id === run.current && setState({ status: 'done', data }),
      (error) => id === run.current && setState({ status: 'error', error }),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, nonce]);
  return [state, useCallback(() => setNonce((n) => n + 1), [])];
}
