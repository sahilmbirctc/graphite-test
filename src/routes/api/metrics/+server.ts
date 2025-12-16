import type { RequestHandler } from '@sveltejs/kit';
import { getSupabaseAdmin } from '$lib/supabaseAdmin';
import { checkRateLimit, getRateLimitHeaders, RATE_LIMITS } from '$lib/middleware/rateLimit';

type Metrics = {
  timestamp: string;
  uptime: number;
  memory: {
    heapUsed: number;
    heapTotal: number;
    external: number;
    rss: number;
  };
  users?: {
    total: number;
    activeLastDay: number;
    activeLastWeek: number;
  };
};

const startTime = Date.now();

/**
 * GET /api/metrics
 * Returns application metrics for monitoring dashboards.
 * Useful for Prometheus, Grafana, or custom monitoring solutions.
 */
export const GET: RequestHandler = async ({ getClientAddress, url }) => {
  // Rate limiting
  const clientIp = getClientAddress();
  const rateLimitResult = checkRateLimit(`metrics:${clientIp}`, RATE_LIMITS.health);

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

  const includeUsers = url.searchParams.get('users') === 'true';
  const memoryUsage = process.memoryUsage();

  const metrics: Metrics = {
    timestamp: new Date().toISOString(),
    uptime: Math.floor((Date.now() - startTime) / 1000),
    memory: {
      heapUsed: Math.round(memoryUsage.heapUsed / 1024 / 1024),
      heapTotal: Math.round(memoryUsage.heapTotal / 1024 / 1024),
      external: Math.round(memoryUsage.external / 1024 / 1024),
      rss: Math.round(memoryUsage.rss / 1024 / 1024)
    }
  };

  // Optionally include user metrics (requires database access)
  if (includeUsers) {
    const admin = getSupabaseAdmin();
    if (admin) {
      try {
        const now = new Date();
        const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
        const oneWeekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();

        // Get total users
        const { count: totalUsers } = await admin
          .from('users')
          .select('*', { count: 'exact', head: true });

        // Get users active in last 24 hours
        const { count: activeLastDay } = await admin
          .from('users')
          .select('*', { count: 'exact', head: true })
          .gte('last_seen_at', oneDayAgo);

        // Get users active in last week
        const { count: activeLastWeek } = await admin
          .from('users')
          .select('*', { count: 'exact', head: true })
          .gte('last_seen_at', oneWeekAgo);

        metrics.users = {
          total: totalUsers ?? 0,
          activeLastDay: activeLastDay ?? 0,
          activeLastWeek: activeLastWeek ?? 0
        };
      } catch (e) {
        console.error('Failed to fetch user metrics:', e);
      }
    }
  }

  // Check format parameter for Prometheus-style output
  const format = url.searchParams.get('format');
  if (format === 'prometheus') {
    const lines = [
      `# HELP app_uptime_seconds Application uptime in seconds`,
      `# TYPE app_uptime_seconds gauge`,
      `app_uptime_seconds ${metrics.uptime}`,
      `# HELP app_memory_heap_used_mb Heap memory used in MB`,
      `# TYPE app_memory_heap_used_mb gauge`,
      `app_memory_heap_used_mb ${metrics.memory.heapUsed}`,
      `# HELP app_memory_heap_total_mb Total heap memory in MB`,
      `# TYPE app_memory_heap_total_mb gauge`,
      `app_memory_heap_total_mb ${metrics.memory.heapTotal}`,
      `# HELP app_memory_rss_mb Resident set size in MB`,
      `# TYPE app_memory_rss_mb gauge`,
      `app_memory_rss_mb ${metrics.memory.rss}`
    ];

    if (metrics.users) {
      lines.push(
        `# HELP app_users_total Total number of users`,
        `# TYPE app_users_total gauge`,
        `app_users_total ${metrics.users.total}`,
        `# HELP app_users_active_day Users active in last 24 hours`,
        `# TYPE app_users_active_day gauge`,
        `app_users_active_day ${metrics.users.activeLastDay}`,
        `# HELP app_users_active_week Users active in last 7 days`,
        `# TYPE app_users_active_week gauge`,
        `app_users_active_week ${metrics.users.activeLastWeek}`
      );
    }

    return new Response(lines.join('\n'), {
      status: 200,
      headers: {
        'Content-Type': 'text/plain; version=0.0.4; charset=utf-8',
        'Cache-Control': 'no-store',
        ...getRateLimitHeaders(rateLimitResult)
      }
    });
  }

  return new Response(JSON.stringify(metrics, null, 2), {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      ...getRateLimitHeaders(rateLimitResult)
    }
  });
};
