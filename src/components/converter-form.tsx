"use client";

import { useState } from "react";
import { CodeBlock } from "./code-block";

interface ConvertResult {
  success: boolean;
  jsx?: string;
  css?: string;
  imageUrls?: string[];
  title?: string;
  error?: string;
}

type ConversionStatus = "idle" | "loading" | "success" | "error";
type TabId = "jsx" | "css" | "images";

export function ConverterForm() {
  const [url, setUrl] = useState("");
  const [status, setStatus] = useState<ConversionStatus>("idle");
  const [result, setResult] = useState<ConvertResult | null>(null);
  const [activeTab, setActiveTab] = useState<TabId>("jsx");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim()) return;

    setStatus("loading");
    setResult(null);

    try {
      const response = await fetch("/api/convert", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: url.trim() }),
      });

      const data: ConvertResult = await response.json();
      setStatus(data.success ? "success" : "error");
      setResult(data);
    } catch {
      setStatus("error");
      setResult({ success: false, error: "Network error. Please try again." });
    }
  };

  const imageCount = result?.imageUrls?.length ?? 0;

  return (
    <div className="space-y-8">
      {/* URL Input Form */}
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex gap-3">
          <input
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://example.com/page"
            required
            className="flex-1 px-4 py-3 rounded-lg bg-zinc-800 border border-zinc-700 text-white placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
          />
          <button
            type="submit"
            disabled={status === "loading"}
            className="px-6 py-3 rounded-lg bg-blue-600 text-white font-medium hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            {status === "loading" ? (
              <span className="flex items-center gap-2">
                <LoadingSpinner />
                Converting...
              </span>
            ) : (
              "Convert"
            )}
          </button>
        </div>
      </form>

      {/* Error Display */}
      {status === "error" && result?.error && (
        <div className="p-4 rounded-lg bg-red-900/30 border border-red-800 text-red-300">
          <p className="font-medium">Conversion failed</p>
          <p className="text-sm mt-1">{result.error}</p>
        </div>
      )}

      {/* Success Result */}
      {status === "success" && result?.success && (
        <div className="space-y-6">
          {/* Stats bar */}
          <div className="flex items-center gap-6 text-sm text-zinc-400">
            <span>
              Page: <strong className="text-white">{result.title}</strong>
            </span>
            <span>
              Images found:{" "}
              <strong className="text-white">{imageCount}</strong>
            </span>
          </div>

          {/* Tabs */}
          <div className="flex gap-1 border-b border-zinc-700">
            <TabButton
              active={activeTab === "jsx"}
              onClick={() => setActiveTab("jsx")}
            >
              JSX Component
            </TabButton>
            <TabButton
              active={activeTab === "css"}
              onClick={() => setActiveTab("css")}
            >
              Extracted CSS
            </TabButton>
            {imageCount > 0 && (
              <TabButton
                active={activeTab === "images"}
                onClick={() => setActiveTab("images")}
              >
                Images ({imageCount})
              </TabButton>
            )}
          </div>

          {/* Tab Content */}
          {activeTab === "jsx" && result.jsx && (
            <CodeBlock
              code={result.jsx}
              language="tsx"
              title="ConvertedPage.tsx"
            />
          )}

          {activeTab === "css" && (
            <CodeBlock
              code={result.css || "/* No embedded styles found */"}
              language="css"
              title="styles.css"
            />
          )}

          {activeTab === "images" && result.imageUrls && (
            <div className="space-y-3">
              <p className="text-sm text-zinc-400">
                These images were found in the source page. Download them to
                your <code className="text-zinc-300">public/</code> directory
                to use locally.
              </p>
              <div className="rounded-lg border border-zinc-700 bg-zinc-900 divide-y divide-zinc-800">
                {result.imageUrls.map((imageUrl, idx) => (
                  <div
                    key={idx}
                    className="flex items-center gap-3 px-4 py-3 text-sm"
                  >
                    <span className="text-zinc-500 w-6 text-right shrink-0">
                      {idx + 1}
                    </span>
                    <a
                      href={imageUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-400 hover:text-blue-300 truncate"
                    >
                      {imageUrl}
                    </a>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Idle State */}
      {status === "idle" && (
        <div className="text-center py-16 text-zinc-500">
          <p className="text-lg">Enter a URL above to convert it to React</p>
          <p className="text-sm mt-2">
            The converter will fetch the page, extract its structure, and
            generate a clean React component with image references.
          </p>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Sub-components                                                     */
/* ------------------------------------------------------------------ */

function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={`px-4 py-2 text-sm font-medium transition-colors cursor-pointer ${
        active
          ? "text-blue-400 border-b-2 border-blue-400"
          : "text-zinc-400 hover:text-zinc-200"
      }`}
    >
      {children}
    </button>
  );
}

function LoadingSpinner() {
  return (
    <svg
      className="animate-spin h-4 w-4"
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
    >
      <circle
        className="opacity-25"
        cx="12"
        cy="12"
        r="10"
        stroke="currentColor"
        strokeWidth="4"
      />
      <path
        className="opacity-75"
        fill="currentColor"
        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
      />
    </svg>
  );
}
