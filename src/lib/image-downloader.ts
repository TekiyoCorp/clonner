import { createHash } from "crypto";
import { writeFile, mkdir } from "fs/promises";
import { join, extname } from "path";
import { existsSync } from "fs";

const IMAGES_DIR = "clonner-assets";

/**
 * Generate a deterministic filename from a URL.
 * Preserves the original extension for correct MIME handling.
 */
function hashFilename(url: string): string {
  const hash = createHash("md5").update(url).digest("hex").slice(0, 12);
  const ext = extname(new URL(url).pathname).split("?")[0] || ".png";
  return `${hash}${ext}`;
}

/**
 * Download a single image and save it to /public/clonner-assets/.
 * Returns the local path relative to /public (for use in <img src="...">).
 * Returns null if download fails.
 */
export async function downloadImage(
  imageUrl: string,
  publicDir: string
): Promise<string | null> {
  try {
    const assetsDir = join(publicDir, IMAGES_DIR);
    if (!existsSync(assetsDir)) {
      await mkdir(assetsDir, { recursive: true });
    }

    const filename = hashFilename(imageUrl);
    const filePath = join(assetsDir, filename);
    const localPath = `/${IMAGES_DIR}/${filename}`;

    // Skip if already downloaded
    if (existsSync(filePath)) {
      return localPath;
    }

    const response = await fetch(imageUrl, {
      signal: AbortSignal.timeout(10_000),
    });

    if (!response.ok) return null;

    const buffer = Buffer.from(await response.arrayBuffer());
    await writeFile(filePath, buffer);

    return localPath;
  } catch {
    console.warn(`Failed to download image: ${imageUrl}`);
    return null;
  }
}

/**
 * Download all images and return a mapping of original URL → local path.
 */
export async function downloadAllImages(
  imageUrls: string[],
  publicDir: string
): Promise<Map<string, string>> {
  const mappings = new Map<string, string>();

  const results = await Promise.allSettled(
    imageUrls.map(async (url) => {
      const localPath = await downloadImage(url, publicDir);
      if (localPath) {
        mappings.set(url, localPath);
      }
    })
  );

  const succeeded = results.filter((r) => r.status === "fulfilled").length;
  console.log(
    `Downloaded ${succeeded}/${imageUrls.length} images successfully`
  );

  return mappings;
}
