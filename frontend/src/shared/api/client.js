// Default is same-origin /api (Docker/Nginx and Vite dev proxy).
// It can be overridden at build time with VITE_API_BASE for sub-path deployments.
export const API_BASE = (import.meta.env.VITE_API_BASE || '/api').replace(/\/$/, '');

const TOKEN_KEY = 'tj_auth_token';

export const tokenStore = {
  get() {
    try {
      return window.localStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  },
  set(token) {
    try {
      window.localStorage.setItem(TOKEN_KEY, token);
    } catch {
      /* storage unavailable */
    }
  },
  clear() {
    try {
      window.localStorage.removeItem(TOKEN_KEY);
    } catch {
      /* storage unavailable */
    }
  },
};

export class ApiError extends Error {
  constructor(message, status, errors = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.errors = errors;
  }

  firstError(field) {
    if (!this.errors) return null;
    if (field && this.errors[field]?.length) return this.errors[field][0];
    const first = Object.values(this.errors)[0];
    return Array.isArray(first) ? first[0] : null;
  }
}

async function request(path, { method = 'GET', body, headers = {} } = {}) {
  const finalHeaders = {
    Accept: 'application/json',
    ...headers,
  };

  const token = tokenStore.get();
  if (token) finalHeaders.Authorization = `Bearer ${token}`;

  let payloadBody = body;
  if (body && !(body instanceof FormData)) {
    finalHeaders['Content-Type'] = 'application/json';
    payloadBody = JSON.stringify(body);
  }

  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      headers: finalHeaders,
      body: payloadBody,
    });
  } catch {
    throw new ApiError('ارتباط با سرور برقرار نشد. اتصال شبکه را بررسی کنید.', 0);
  }

  if (response.status === 204) return null;

  let payload = null;
  const text = await response.text();
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    if (response.status === 401 && tokenStore.get()) {
      tokenStore.clear();
      window.dispatchEvent(new Event('tj:unauthorized'));
    }

    const fallbackMessages = {
      401: 'نشست شما منقضی شده است؛ دوباره وارد شوید.',
      403: 'شما به این بخش دسترسی ندارید.',
      404: 'موردی یافت نشد.',
      429: 'تعداد درخواست‌ها زیاد است؛ کمی بعد دوباره تلاش کنید.',
      500: 'خطای غیرمنتظره‌ای در سرور رخ داد.',
    };

    throw new ApiError(
      payload?.message || fallbackMessages[response.status] || 'درخواست انجام نشد.',
      response.status,
      payload?.errors || null,
    );
  }

  return payload;
}

export const api = {
  get: (path) => request(path),
  post: (path, body) => request(path, { method: 'POST', body }),
  patch: (path, body) => request(path, { method: 'PATCH', body }),
  put: (path, body) => request(path, { method: 'PUT', body }),
  delete: (path) => request(path, { method: 'DELETE' }),
  upload: (path, formData) => request(path, { method: 'POST', body: formData }),
  download,
};

async function download(path) {
  const headers = { Accept: '*/*' };
  const token = tokenStore.get();
  if (token) headers.Authorization = `Bearer ${token}`;

  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, { headers });
  } catch {
    throw new ApiError('ارتباط با سرور برقرار نشد.', 0);
  }

  if (!response.ok) {
    if (response.status === 401 && tokenStore.get()) {
      tokenStore.clear();
      window.dispatchEvent(new Event('tj:unauthorized'));
    }
    throw new ApiError(response.status === 404 ? 'فایل یافت نشد.' : 'دریافت فایل انجام نشد.', response.status);
  }

  const disposition = response.headers.get('content-disposition') || '';
  const utf8Name = disposition.match(/filename\*=UTF-8''([^;]+)/i);
  const simpleName = disposition.match(/filename="?([^";]+)"?/i);

  let filename = 'download';
  if (utf8Name) filename = decodeURIComponent(utf8Name[1]);
  else if (simpleName) filename = simpleName[1];

  return { blob: await response.blob(), filename };
}
