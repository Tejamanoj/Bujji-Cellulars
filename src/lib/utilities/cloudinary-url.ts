/**
 * Optimizes strictly PUBLIC Cloudinary image URLs with responsive width,
 * automatic modern format (WebP/AVIF), and automatic quality.
 *
 * Private authenticated proxy URLs (`/api/uploads/asset/...`) and local
 * static assets (`/images/...`) are always returned untouched.
 */
export function optimizeCloudinaryUrl(
  url: string | null | undefined,
  width = 640
): string {
  if (!url) return "";
  if (url.startsWith("/")) return url;
  if (!url.includes("res.cloudinary.com/") || !url.includes("/image/upload/")) {
    return url;
  }
  // Avoid double-injecting transformations if already transformed
  if (/\/image\/upload\/[^/]*(f_auto|q_auto|w_\d+)/.test(url)) {
    return url;
  }
  const safeWidth = Math.max(80, Math.min(1600, Math.round(width)));
  return url.replace(
    "/image/upload/",
    `/image/upload/f_auto,q_auto,c_limit,w_${safeWidth}/`
  );
}
