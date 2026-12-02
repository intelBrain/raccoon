const INTERNAL_REDIRECT_ORIGIN = "http://raccoon.invalid";

export function internalRedirectPath(path: string) {
  const destination = new URL(path, INTERNAL_REDIRECT_ORIGIN);
  if (destination.origin !== INTERNAL_REDIRECT_ORIGIN) {
    throw new Error("Redirect destination must be an internal path.");
  }
  return `${destination.pathname}${destination.search}${destination.hash}`;
}
