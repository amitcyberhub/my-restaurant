# Global Owner Image Optimization

All current Owner/Manager file-upload controls use the shared helper in `lib/image-optimizer.ts`:

- Restaurant logo
- Homepage cover / hero image
- Offer / coupon banner
- Menu item image (Owner Manage screen)
- Menu item image (Manager Control screen)

Supported uploads: PNG, JPG/JPEG and WebP, up to 15 MB each. The browser resizes large images to the section's configured maximum dimension and encodes them as WebP at the configured quality. WebP supports transparency, so transparent logos remain transparent. If an already-small original is smaller than the generated WebP, the smaller original is retained.

Uploads are stored in Supabase Storage with a one-year cache-control header and unique file names. The customer homepage should continue using the stored optimized URLs. For newly added image sections, call `uploadOptimizedImage(...)` rather than uploading the raw `File` directly.

Notes:
- Animated GIFs, SVGs, HEIC and other formats are not accepted by this raster-image pipeline.
- Existing images already stored in Supabase are not retroactively converted; re-upload them through the Owner/Manager screen to optimize them.
- This is client-side optimization. It does not replace Supabase Storage access policies or server-side authorization.
