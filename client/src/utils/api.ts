/**
 * VINEWOOD Unified API Client
 * Automatically manages Authorization Bearer tokens, token refresh, and error recovery.
 */

export function getAuthToken(): string | null {
  try {
    const token = localStorage.getItem('vw_token');
    if (!token || token === 'null' || token === 'undefined' || token.trim() === '') {
      return null;
    }
    return token.trim();
  } catch (e) {
    return null;
  }
}

export function setAuthToken(token: string | null): void {
  try {
    if (!token || token === 'null' || token === 'undefined') {
      localStorage.removeItem('vw_token');
    } else {
      localStorage.setItem('vw_token', token.trim());
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('vw-auth-ready'));
      }
    }
  } catch (e) {
    console.error('Failed to set auth token in localStorage', e);
  }
}

/**
 * Perform an authenticated API request with automatic token attachment,
 * response header token refresh, and one-time 401 retry recovery.
 */
export async function apiFetch(url: string, options: RequestInit = {}): Promise<Response> {
  const token = getAuthToken();
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string> || {})
  };

  if (options.body && typeof options.body === 'string' && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  if (token && !headers['Authorization']) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  try {
    let res = await fetch(url, { ...options, headers });

    // Handle transparent auto-refreshed token from backend response headers
    const refreshedToken = res.headers.get('X-Refreshed-Token');
    if (refreshedToken && refreshedToken !== 'null' && refreshedToken !== 'undefined') {
      setAuthToken(refreshedToken);
    }

    // If 401 session expired, attempt silent token refresh once and retry
    if (res.status === 401 && !url.includes('/api/auth/')) {
      try {
        const refreshRes = await fetch('/api/auth/refresh', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { 'Authorization': `Bearer ${token}` } : {})
          }
        });
        const refreshData = await refreshRes.json();
        if (refreshData.success && refreshData.token) {
          setAuthToken(refreshData.token);
          headers['Authorization'] = `Bearer ${refreshData.token}`;
          res = await fetch(url, { ...options, headers });
        }
      } catch (refreshErr) {
        console.warn('[API] Auto-refresh session attempt failed:', refreshErr);
      }
    }

    return res;
  } catch (networkErr) {
    throw networkErr;
  }
}

/**
 * Convenient json helper
 */
export async function apiFetchJson<T = any>(url: string, options: RequestInit = {}): Promise<T> {
  const res = await apiFetch(url, options);
  const data = await res.json();
  return data as T;
}
