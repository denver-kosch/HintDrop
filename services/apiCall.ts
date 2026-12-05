import ENDPOINT from "./serverEndpoint";
import { getToken } from "./storeFuncs";

const suspensionListeners = new Set<(token: string) => void>();

export const onAccountSuspended = (listener: (token: string) => void) => {
	suspensionListeners.add(listener);
	return () => { suspensionListeners.delete(listener); };
};

type ApiMethod = "GET" | "POST" | "PATCH" | "DELETE" | "PUT";

const buildUrl = (api: string, query?: Record<string, unknown>) => {
	const trimmedEndpoint = ENDPOINT.endsWith("/") ? ENDPOINT.slice(0, -1) : ENDPOINT;
	const normalizedApi = api.startsWith("/") ? api : `/${api}`;
	const url = new URL(`${trimmedEndpoint}${normalizedApi}`);

	if (query) {
		Object.entries(query).forEach(([key, value]) => {
			if (value === undefined || value === null) return;
			if (Array.isArray(value)) value.forEach(item => url.searchParams.append(key, String(item)));
			else url.searchParams.set(key, String(value));
		});
	}

	return url.toString();
};

type ApiRequestOptions = {
	method?: ApiMethod;
	body?: Record<string, unknown> | FormData;
	headers?: HeadersInit;
	auth?: boolean;
	signal?: AbortSignal;
	responseType?: "blob";
};

async function apiCall<T=unknown>(api: string, { method = "GET", body = {}, headers = {}, auth = true, signal, responseType}: ApiRequestOptions = {}) : Promise<T>{
	const token = auth ? getToken() : null;
	const isGet = method === "GET";
	const isFormData = body instanceof FormData;
	const apiLink = buildUrl(api, isGet && !isFormData ? body : undefined);
	const finalHeaders = new Headers(headers);

	if (auth && token) finalHeaders.set("Authorization", `Bearer ${token}`);
	
	if (!isFormData && !finalHeaders.has("Content-Type")) finalHeaders.set("Content-Type", "application/json");

	try {
		const fetchOptions: RequestInit = {
			method,
			headers: finalHeaders,
			signal,
			...(!isGet && { body: isFormData ? body : JSON.stringify(body) }),
		};
		const result = await fetch(apiLink, fetchOptions);
		if (result.ok && responseType === "blob") return await result.blob() as T;
		const text = await result.text();
		let data;
		try { data = text ? JSON.parse(text) : {}; } 
		catch { data = text; }

		if (result.ok) return data as T;

		const error = Object.assign(
			new Error(data?.error || data?.message || text || `Request failed with status ${result.status}`),
			{ code: data?.code, status: result.status },
		);
		if (result.status === 403 && error.code === 'ACCOUNT_SUSPENDED' && token) {
			for (const listener of suspensionListeners) listener(token);
		}
		throw error;
	} catch (error) {
		// Screens cancel their reads when you leave. This is not a failed API response.
		if (!signal?.aborted) console.error("Error making API call:", error);
		throw error;
	}
};

export default apiCall;
