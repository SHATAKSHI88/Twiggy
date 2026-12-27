const KEY = 'twiggy_token';
export const token = {
  get: () => localStorage.getItem(KEY),
  set: (t: string) => localStorage.setItem(KEY, t),
  clear: () => localStorage.removeItem(KEY),
};

export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

export async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method,
    headers: {
      ...(body !== undefined && { 'content-type': 'application/json' }),
      ...(token.get() && { authorization: `Bearer ${token.get()}` }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(data?.message ?? `Request failed (${res.status})`, res.status);
  return data as T;
}

export interface Profile {
  name?: string;
  diet: string;
  allergens: string[];
  city: string;
  address: { line: string };
  budget: number | null;
}
export interface Cart {
  restaurantName: string | null;
  items: { dishId: string; name: string; quantity: number; lineTotal: number; vegType: string }[];
  itemTotal: number;
  budget: number | null;
  overBudget: boolean;
  etaMinutes: number | null;
  warnings: string[];
  allergenNotice?: string;
}
export interface Order {
  orderId: string;
  status: string;
  restaurantName: string;
  itemTotal: number;
  estimatedDeliveryAt: string;
  cancellable: boolean;
}
