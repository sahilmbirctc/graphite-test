import type { RequestHandler } from '@sveltejs/kit';
import { getSession } from '$lib/auth/session';
import { getUserByHandle } from '$lib/services/userService';
import { checkRateLimit, getRateLimitHeaders, RATE_LIMITS } from '$lib/middleware/rateLimit';

/**
 * GET /api/user/me
 * Returns the current authenticated user's profile information.
 * Requires a valid session cookie.
 */
export const GET: RequestHandler = async ({ cookies, getClientAddress }) => {
  // Rate limiting
  const clientIp = getClientAddress();
  const rateLimitResult = checkRateLimit(`user-me:${clientIp}`, RATE_LIMITS.api);

  if (!rateLimitResult.allowed) {
    return new Response(
      JSON.stringify({
        error: 'rate_limited',
        message: 'Too many requests. Please try again later.',
        retryAfterMs: rateLimitResult.retryAfterMs
      }),
      {
        status: 429,
        headers: {
          'Content-Type': 'application/json',
          ...getRateLimitHeaders(rateLimitResult)
        }
      }
    );
  }

  // Check session
  const session = getSession(cookies);
  if (!session) {
    return new Response(
      JSON.stringify({
        error: 'unauthorized',
        message: 'Not authenticated. Please log in first.'
      }),
      {
        status: 401,
        headers: {
          'Content-Type': 'application/json',
          ...getRateLimitHeaders(rateLimitResult)
        }
      }
    );
  }

  // Fetch user from database
  const user = await getUserByHandle(session.handle);
  if (!user) {
    return new Response(
      JSON.stringify({
        error: 'user_not_found',
        message: 'User account not found. Please log in again.'
      }),
      {
        status: 404,
        headers: {
          'Content-Type': 'application/json',
          ...getRateLimitHeaders(rateLimitResult)
        }
      }
    );
  }

  return new Response(
    JSON.stringify({
      user: {
        id: user.id,
        handle: user.bskyHandle,
        did: user.bskyDid,
        displayName: user.displayName,
        avatarUrl: user.avatarUrl,
        verifiedAt: user.verifiedAt,
        lastSeenAt: user.lastSeenAt,
        createdAt: user.createdAt
      }
    }),
    {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'private, no-cache',
        ...getRateLimitHeaders(rateLimitResult)
      }
    }
  );
};
