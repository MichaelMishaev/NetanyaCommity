'use client';

import { createContext } from 'react';

/**
 * The retry of the nearest `RefreshOnRetry` (`SectionBoundary` includes one). An `ErrorState`
 * rendered by a server component cannot receive a function prop, so it reads its retry from here.
 */
export const RetryContext = createContext<(() => void) | null>(null);
