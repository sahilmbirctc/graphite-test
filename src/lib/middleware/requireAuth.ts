import type { RequestEvent } from '@sveltejs/kit';
import { getSession, type SessionData } from '$lib/auth/session';

export type AuthenticatedEvent = RequestEvent & {
  locals: RequestEvent['locals'] & {
    session: SessionData;
  };
};

/**
 * Validates that a request has a valid session.
 * Returns the session data if valid, or null if not authenticated.
 */
export function validateSession(event: RequestEvent): SessionData | null {
  return getSession(event.cookies);
}

/**
 * Creates an unauthorized response for unauthenticated requests.
 */
export function unauthorizedResponse(message?: string): Response {
  return new Response(
    JSON.stringify({
      error: 'unauthorized',
      message: message || 'Authentication required. Please log in.'
    }),
    {
      status: 401,
      headers: {
        'Content-Type': 'application/json',
        'WWW-Authenticate': 'Cookie'
      }
    }
  );
}

/**
 * Creates a forbidden response for insufficient permissions.
 */
export function forbiddenResponse(message?: string): Response {
  return new Response(
    JSON.stringify({
      error: 'forbidden',
      message: message || 'You do not have permission to perform this action.'
    }),
    {
      status: 403,
      headers: {
        'Content-Type': 'application/json'
      }
    }
  );
}

/**
 * Helper to check if a session belongs to a specific user handle.
 */
export function isUserHandle(session: SessionData, handle: string): boolean {
  return session.handle.toLowerCase() === handle.toLowerCase();
}

/**
 * Helper to check if a session is still fresh (verified recently).
 * @param session - The session to check
 * @param maxAgeMs - Maximum age in milliseconds (default: 24 hours)
 */
export function isSessionFresh(session: SessionData, maxAgeMs: number = 24 * 60 * 60 * 1000): boolean {
  const verifiedAt = new Date(session.verifiedAt).getTime();
  const now = Date.now();
  return (now - verifiedAt) < maxAgeMs;
}
