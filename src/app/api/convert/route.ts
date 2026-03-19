import { NextRequest, NextResponse } from "next/server";
import {
  convertHtmlToJsx,
  extractImageUrls,
  extractStyles,
} from "@/lib/converter";

export const maxDuration = 30;

interface ConvertRequest {
  url: string;
}

interface ConvertResponse {
  success: boolean;
  jsx?: string;
  css?: string;
  imageUrls?: string[];
  title?: string;
  error?: string;
}

/**
 * POST /api/convert
 *
 * Accepts { url: string } and returns:
 * - The generated JSX component (with original image URLs preserved)
 * - Extracted CSS from <style> blocks
 * - A list of image URLs for optional local download
 */
export async function POST(
  request: NextRequest
): Promise<NextResponse<ConvertResponse>> {
  try {
    const body = (await request.json()) as ConvertRequest;
    const { url } = body;

    if (!url || typeof url !== "string") {
      return NextResponse.json(
        { success: false, error: "A valid URL is required." },
        { status: 400 }
      );
    }

    // Validate URL format
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(url);
      if (!["http:", "https:"].includes(parsedUrl.protocol)) {
        throw new Error("Invalid protocol");
      }
    } catch {
      return NextResponse.json(
        { success: false, error: "Invalid URL format. Use http:// or https://." },
        { status: 400 }
      );
    }

    // Step 1: Fetch the target page
    const pageResponse = await fetch(parsedUrl.href, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (compatible; Clonner/1.0; +https://clonner.vercel.app)",
        Accept: "text/html,application/xhtml+xml",
      },
      signal: AbortSignal.timeout(15_000),
    });

    if (!pageResponse.ok) {
      return NextResponse.json(
        {
          success: false,
          error: `Failed to fetch URL: HTTP ${pageResponse.status}`,
        },
        { status: 502 }
      );
    }

    const html = await pageResponse.text();

    // Step 2: Extract image URLs (resolved to absolute)
    const imageUrls = extractImageUrls(html, parsedUrl.href);

    // Step 3: Convert HTML → JSX (images keep their remote URLs)
    const result = convertHtmlToJsx(html, parsedUrl.href);

    // Step 4: Extract CSS from <style> blocks
    const css = extractStyles(html);

    return NextResponse.json({
      success: true,
      jsx: result.jsx,
      css: css || result.css,
      imageUrls,
      title: result.title,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "An unexpected error occurred.";
    return NextResponse.json(
      { success: false, error: message },
      { status: 500 }
    );
  }
}
