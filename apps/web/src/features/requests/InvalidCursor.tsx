import { BackToFirstLink } from './BackToFirstLink';

export function InvalidCursor() {
  return (
    <div
      role="alert"
      className="mt-6 flex flex-col items-start gap-3 rounded-md border border-border bg-surface p-6"
    >
      <h2 className="text-lg font-semibold">This page is not available</h2>
      <p className="text-muted">
        The link is invalid or has expired. Go back to the newest requests.
      </p>
      <BackToFirstLink />
    </div>
  );
}
