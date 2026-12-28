import { useState } from 'react';

// Asks once more in place, for actions that cannot be undone.
export default function ConfirmButton({ children, question, confirmLabel, onConfirm, disabled }) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return <button type="button" className="quiet-button" onClick={() => setAsking(true)} disabled={disabled}>{children}</button>;
  }
  return (
    <span className="confirm" role="group" aria-label={question}>
      <span>{question}</span>
      <button type="button" className="quiet-button is-danger" onClick={() => { setAsking(false); onConfirm(); }}>{confirmLabel}</button>
      <button type="button" className="quiet-button" autoFocus onClick={() => setAsking(false)}>Keep it</button>
    </span>
  );
}
