/* The sign-in screen. Signed out, it takes the place of whichever page the
   address names, so signing in opens that page. There's no sign-up: people are
   added in Supabase's dashboard. */

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AuthError, signIn, SIGN_IN_UNREACHABLE, useEndMessage } from '../lib/auth';
import { Field } from './RecordDialog';
import styles from './SignIn.module.css';
import { Mark } from './Sidebar';

interface FieldErrors {
  email?: string;
  password?: string;
}

function check(email: string, password: string): FieldErrors {
  const errors: FieldErrors = {};
  if (!email.trim()) errors.email = 'Enter your email';
  if (!password) errors.password = 'Enter your password';
  return errors;
}

export function SignIn() {
  const endMessage = useEndMessage();
  const emailRef = useRef<HTMLInputElement>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  useEffect(() => emailRef.current?.focus(), []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const errors = check(email, password);
    setFieldErrors(errors);
    if (errors.email || errors.password) return;
    setError(null);
    setSigningIn(true);
    try {
      await signIn(email.trim(), password);
    } catch (failure) {
      setError(failure instanceof AuthError ? failure.message : SIGN_IN_UNREACHABLE);
      setSigningIn(false);
    }
  }

  const message = error ?? endMessage;
  return (
    <div className={styles.page}>
      <main className={styles.panel}>
        <div className={styles.brand}>
          <Mark />
          <h1 className={styles.name}>Accountable</h1>
        </div>
        <p className={styles.tagline}>Customers, deals and follow-ups in one place</p>
        <form className={styles.form} onSubmit={submit} noValidate aria-label="Sign in">
          <Field id="sign-in-email" label="Email" error={fieldErrors.email}>
            <input
              ref={emailRef}
              id="sign-in-email"
              className="input"
              type="email"
              autoComplete="username"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              aria-invalid={Boolean(fieldErrors.email) || undefined}
              aria-describedby={fieldErrors.email ? 'sign-in-email-error' : undefined}
            />
          </Field>
          <Field id="sign-in-password" label="Password" error={fieldErrors.password}>
            <input
              id="sign-in-password"
              className="input"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              aria-invalid={Boolean(fieldErrors.password) || undefined}
              aria-describedby={fieldErrors.password ? 'sign-in-password-error' : undefined}
            />
          </Field>
          {message ? (
            <p className={styles.error} role="alert">
              {message}
            </p>
          ) : null}
          <button type="submit" className={`btn btn-primary ${styles.submit}`} disabled={signingIn}>
            {signingIn ? 'Signing in' : 'Sign in'}
          </button>
        </form>
      </main>
      <p className={styles.noAccount}>No account? Ask whoever runs Accountable to add you.</p>
    </div>
  );
}
