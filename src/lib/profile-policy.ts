export const MIN_BIO_LENGTH = 40;

export function hasCompletedBio(bio?: string | null) {
  return Boolean(bio && bio.trim().length >= MIN_BIO_LENGTH);
}
