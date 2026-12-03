'use client';

import { useActionState } from 'react';
import { Button } from '@/components/common/Button';
import { Card } from '@/components/common/Card';
import { admin as t } from '@/locales/he/admin';
import { signInAction, type LoginState } from '@/server/admin/actions';

const INITIAL: LoginState = { status: 'idle' };
const ERROR_ID = 'login-error';

/** The password form. It also works without JavaScript: the action runs on the server either way. */
export function LoginForm() {
  const [state, action, pending] = useActionState(signInAction, INITIAL);
  const error = state.status === 'idle' ? null : t.login.errors[state.status];

  return (
    <Card className="p-4">
      <form action={action} className="grid gap-4">
        <div className="grid gap-1.5">
          <label htmlFor="password" className="text-subhead font-semibold">
            {t.login.password}
          </label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            dir="ltr"
            aria-invalid={state.status === 'wrong' || undefined}
            aria-describedby={error ? ERROR_ID : undefined}
            className="min-h-12 w-full min-w-0 rounded-tile bg-fill px-3.5 text-body"
          />
        </div>
        {error && (
          <p id={ERROR_ID} role="alert" className="rounded-tile bg-bad-bg px-4 py-3 text-subhead font-semibold text-bad">
            {error}
          </p>
        )}
        <Button type="submit" variant="primary" disabled={pending}>
          {t.login.submit}
        </Button>
      </form>
    </Card>
  );
}
