import * as convex from 'convex/nextjs';

// In Docker the browser reaches Convex at the public URL baked into NEXT_PUBLIC_CONVEX_URL,
// but the server must use the container network, so CONVEX_SERVER_URL overrides it on the server.
const withServerUrl = <T extends (fn: never, args?: never, options?: convex.NextjsOptions) => unknown>(call: T) =>
  ((fn: never, args?: never, options?: convex.NextjsOptions) => {
    const url = process.env.CONVEX_SERVER_URL;
    return call(fn, args, url ? { url, ...options } : options);
  }) as T;

export const fetchQuery = withServerUrl(convex.fetchQuery);
export const fetchMutation = withServerUrl(convex.fetchMutation);
export const fetchAction = withServerUrl(convex.fetchAction);
