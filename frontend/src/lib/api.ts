const API_BASE_URL = import.meta.env.PROD ? '/api' : 'http://localhost:5000/api';

export async function apiFetch(endpoint: string, options: RequestInit = {}) {
    const token = localStorage.getItem('token');


    // We set up default headers. If the request isn't sending FormData (like files), we default to JSON.
    const headers: Record<string, string> = {
        ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
        ...(options.headers as Record<string, string>),
    };

    if(token) {
        headers['Authorization'] = `Bearer ${token}`;
    }

    const response = await fetch(`${API_BASE_URL}/${endpoint}`, {
        cache: 'no-store',
        ...options,
        headers,
    });

    const rawText = await response.text();
    let data: any = null;
    if (rawText) {
        try {
            data = JSON.parse(rawText);
        } catch {
            // Non-JSON response (e.g., nginx HTML error page on 502/504)
        }
    }

    if (!response.ok) {
        throw new Error(data?.error || `Request failed (${response.status} ${response.statusText || 'Error'})`);
    }

    if (data === null) {
        throw new Error('Server returned an unexpected non-JSON response');
    }

    return data;
}
