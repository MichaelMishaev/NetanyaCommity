import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// Vitest globals are off, so Testing Library does not register its own cleanup.
afterEach(() => {
  cleanup();
});
