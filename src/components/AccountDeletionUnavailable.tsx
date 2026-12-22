type Props = { onRequest: () => void };

/**
 * Direct account deletion is not exposed by the current backend.
 * This component sends users to the existing, reviewed privacy-request flow
 * rather than presenting a confirmation that cannot delete their account.
 */
export default function AccountDeletionUnavailable({ onRequest }: Props) {
  return (
    <section className="settings-capability-note" aria-labelledby="account-deletion-title">
      <h3 id="account-deletion-title">Delete account</h3>
      <p>Direct account deletion isn't available yet. You can send a deletion request for review.</p>
      <button type="button" className="outline-button" onClick={onRequest}>
        Request account deletion
      </button>
    </section>
  );
}
