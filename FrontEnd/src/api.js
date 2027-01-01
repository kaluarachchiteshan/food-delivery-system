// Every call to the backend goes through here. In Docker and on Azure the
// API is on the same origin (Nginx forwards /api); in development Vite does.
export const API_BASE_URL = import.meta.env.VITE_API_URL || '';

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

export async function api(path, { method = 'GET', body, token } = {}) {
  const headers = {};
  // A photo is sent as it is, everything else as JSON.
  const isFile = body instanceof Blob;
  if (body !== undefined) headers['Content-Type'] = isFile ? body.type : 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: body === undefined || isFile ? body : JSON.stringify(body),
    });
  } catch {
    throw new ApiError('We couldn’t reach the server. Check your connection and try again.', 0);
  }

  // A proxy error (backend restarting) returns HTML, not JSON.
  const data = await response.json().catch(() => ({}));
  if (!response.ok && !data.message && [502, 503, 504].includes(response.status)) {
    throw new ApiError('Our kitchen is offline for a moment. Please try again shortly.', response.status);
  }
  if (!response.ok) {
    throw new ApiError(data.message || data.error || 'Something went wrong. Please try again.', response.status);
  }
  return data;
}
