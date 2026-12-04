import { WinesBackToFirst } from './WinesBackToFirst';

type InvalidWineCursorProps = {
  href: string;
  onClick: () => void;
};

export function InvalidWineCursor({ href, onClick }: InvalidWineCursorProps) {
  return (
    <div role="alert" className="flex flex-col items-start gap-3">
      <p className="text-muted">
        This page of wines is not available. The link is invalid or has expired.
      </p>
      <WinesBackToFirst href={href} onClick={onClick} />
    </div>
  );
}
