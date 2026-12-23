/**
 * Writes query params without a navigation: the native History API keeps
 * `useSearchParams` in sync and doesn't refetch the route. A null or empty
 * value removes the param.
 */
export function replaceParams(
  searchParams: URLSearchParams | { toString(): string },
  updates: Record<string, string | null>,
) {
  const params = new URLSearchParams(searchParams.toString());
  for (const [key, value] of Object.entries(updates)) {
    if (value) params.set(key, value);
    else params.delete(key);
  }
  const qs = params.toString();
  window.history.replaceState(null, "", qs ? `?${qs}` : window.location.pathname);
}
