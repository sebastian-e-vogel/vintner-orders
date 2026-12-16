import { Banner } from '@/components/ui/Banner';

export type SaveStatus = 'idle' | 'success' | 'error' | 'forbidden';

type SaveFeedbackProps = {
  success: { label: string; time: string } | null;
  status: SaveStatus;
};

export function SaveFeedback({ success, status }: SaveFeedbackProps) {
  return (
    <>
      <div role="status">
        {success && (
          <Banner tone="success">
            <strong>The policy is now {success.label}.</strong> Updated at{' '}
            {success.time}. The next request any rep saves follows it.
          </Banner>
        )}
      </div>
      <div role="alert">
        {status === 'error' && (
          <Banner tone="danger">
            The policy could not be updated, so nothing has changed. Your
            selection is still in place; please try again.
          </Banner>
        )}
        {status === 'forbidden' && (
          <Banner tone="danger">
            Only admins can change the inventory policy. Your role may have
            changed, so reload the page.
          </Banner>
        )}
      </div>
    </>
  );
}
