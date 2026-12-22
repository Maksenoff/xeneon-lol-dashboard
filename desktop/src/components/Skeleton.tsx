export function Skeleton({ width = '100%', height = '1.5rem', radius }: { width?: string; height?: string; radius?: string }) {
  return <div className="skeleton" style={{ width, height, borderRadius: radius }} aria-hidden />;
}
