import type { Cookies } from '@sveltejs/kit';
import { getUserByHandle } from '$lib/services/userService';

export type SessionData = {
  userId: string;
  handle: string;
  verifiedAt: string;
  expiresAt?: string;
};

/**
 * Session configuration constants
 */
export const SESSION_CONFIG = {
  cookieName: 'session',
  maxAgeSeconds: 30 * 24 * 60 * 60, // 30 days
  refreshThresholdSeconds: 7 * 24 * 60 * 60, // Refresh if less than 7 days remaining
} as const;

/**
 * Get the current session from cookies.
 * Returns null if no valid session exists.
 */
export function getSession(cookies: Cookies): SessionData | null {
  try {
    const sessionCookie = cookies.get('session');
    if (!sessionCookie) return null;
    const session = JSON.parse(sessionCookie) as SessionData;
    // Basic validation
    if (!session.userId || !session.handle || !session.verifiedAt) return null;
    return session;
  } catch {
    return null;
  }
}

/**
 * Clear the session cookie.
 */
export function clearSession(cookies: Cookies): void {
  cookies.delete('session', { path: '/' });
}

/**
 * Get the current authenticated user's handle.
 * Returns null if not authenticated.
 */
export function getCurrentUserHandle(cookies: Cookies): string | null {
  const session = getSession(cookies);
  return session?.handle ?? null;
}

/**
 * Check if a session is expired.
 */
export function isSessionExpired(session: SessionData): boolean {
  if (!session.expiresAt) return false;
  return new Date(session.expiresAt).getTime() < Date.now();
}

/**
 * Check if a session should be refreshed (less than threshold remaining).
 */
export function shouldRefreshSession(session: SessionData): boolean {
  if (!session.expiresAt) return false;
  const expiresAt = new Date(session.expiresAt).getTime();
  const now = Date.now();
  const remainingSeconds = (expiresAt - now) / 1000;
  return remainingSeconds < SESSION_CONFIG.refreshThresholdSeconds;
}

/**
 * Create a new session cookie with the given data.
 */
export function createSession(cookies: Cookies, data: Omit<SessionData, 'expiresAt'>): void {
  const expiresAt = new Date(Date.now() + SESSION_CONFIG.maxAgeSeconds * 1000).toISOString();
  const sessionData: SessionData = { ...data, expiresAt };

  cookies.set(SESSION_CONFIG.cookieName, JSON.stringify(sessionData), {
    path: '/',
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: SESSION_CONFIG.maxAgeSeconds
  });
}

/**
 * Refresh an existing session by extending its expiration.
 */
export function refreshSession(cookies: Cookies, session: SessionData): void {
  createSession(cookies, {
    userId: session.userId,
    handle: session.handle,
    verifiedAt: session.verifiedAt
  });
}

