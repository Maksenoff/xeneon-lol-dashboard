export function Skeleton({ width = '100%', height = 'var(--space-5)' }: { width?: string; height?: string }) {
  return <div className="skeleton" style={{ width, height }} aria-hidden />;
}
