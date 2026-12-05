import type { ApiContract } from '@gunes-payi/shared';
import { API_ROUTES } from '@gunes-payi/shared';
export type ApiKey = Extract<keyof ApiContract, keyof typeof API_ROUTES>;
export type Req<K extends ApiKey> = NonNullable<ApiContract[K]>['request'];
export type Res<K extends ApiKey> = NonNullable<ApiContract[K]>['response'];
export class ApiException extends Error {
  constructor(public status: number, public code: string, message: string) { super(message); }
}
export const errorMessage = (e: unknown): string => e instanceof Error ? e.message : 'Bir şey ters gitti. Biraz sonra tekrar dene.';
export function backendPath(key: ApiKey, req: Record<string, unknown>) {
  const route = API_ROUTES[key];
  const body = { ...req };
  let path: string = route.path;
  for (const param of ['id', 'no']) if (path.includes(`:${param}`)) {
    path = path.replace(`:${param}`, encodeURIComponent(String(body[param]))); delete body[param];
  }
  delete body.range;
  return { path, method: route.method, body: route.method === 'GET' ? undefined : body };
}
