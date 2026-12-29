import './AccountLoading.css'

export default function AccountLoading({ message = 'Loading account' }) {
  return (
    <main className="account-loading" role="status" aria-live="polite">
      <span className="account-loading__spinner" aria-hidden="true" />
      <span>{message}</span>
    </main>
  )
}
