/**
 * Shared image pipeline for every Owner/Manager image upload.
 * Accepted source formats: PNG, JPG/JPEG and WebP.
 * Raster photographs and transparent PNGs are resized and encoded as WebP
 * (WebP supports alpha transparency). If the browser cannot decode/encode the
 * image, the upload fails with a clear message instead of silently uploading
 * an unoptimized file.
 */
const ACCEPTED_IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);
const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;

export async function optimizeImageUpload(
  file: File,
  maxDimension = 1920,
  quality = 0.82,
): Promise<File> {
  if (!ACCEPTED_IMAGE_TYPES.has(file.type)) {
    throw new Error("Please upload a PNG, JPG/JPEG or WebP image.");
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error("Image must be 15 MB or smaller.");
  }

  if (typeof createImageBitmap === "undefined") {
    throw new Error("This browser does not support image optimization. Please use an updated browser.");
  }

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("This image could not be opened. Please choose a valid PNG, JPG or WebP file.");
  }

  try {
    const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d", { alpha: true });
    if (!context) throw new Error("Image optimization could not start. Please try again.");

    // Keep transparent pixels for logos while reducing file size using WebP.
    context.clearRect(0, 0, width, height);
    context.drawImage(bitmap, 0, 0, width, height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/webp", Math.min(0.92, Math.max(0.5, quality))),
    );
    if (!blob) throw new Error("Could not optimize this image. Please try another image.");

    const baseName = file.name.replace(/\.[^.]+$/, "") || "image";
    const optimized = new File([blob], `${baseName}-optimized.webp`, {
      type: "image/webp",
      lastModified: Date.now(),
    });

    // Do not replace a smaller original when WebP encoding would increase size.
    if (optimized.size >= file.size && width === bitmap.width && height === bitmap.height) {
      return file;
    }
    return optimized;
  } finally {
    bitmap.close();
  }
}

export async function uploadOptimizedImage(
  supabase: any,
  bucket: string,
  folder: string,
  file: File,
  options: { maxDimension?: number; quality?: number; maxSizeMB?: number } = {},
): Promise<{ url: string; path: string; file: File; optimized: boolean }> {
  const optimizedFile = await optimizeImageUpload(
    file,
    options.maxDimension ?? 1920,
    options.quality ?? 0.82,
  );
  const ext = optimizedFile.type === "image/webp" ? "webp" : optimizedFile.type === "image/png" ? "png" : "jpg";
  const safeFolder = folder.replace(/^\/+|\/+$/g, "").replace(/[^a-zA-Z0-9/_-]/g, "-");
  const path = `${safeFolder}/${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${ext}`;
  const { error } = await supabase.storage.from(bucket).upload(path, optimizedFile, {
    cacheControl: "31536000",
    upsert: false,
    contentType: optimizedFile.type,
  });
  if (error) throw error;
  const { data } = supabase.storage.from(bucket).getPublicUrl(path);
  return { url: data.publicUrl, path, file: optimizedFile, optimized: optimizedFile !== file };
}
