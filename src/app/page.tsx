import { ConverterForm } from "@/components/converter-form";

export default function HomePage() {
  return (
    <main className="min-h-screen bg-zinc-950 text-white">
      <div className="max-w-4xl mx-auto px-6 py-16">
        {/* Header */}
        <header className="mb-12 text-center">
          <h1 className="text-4xl font-bold tracking-tight">
            Clonner
          </h1>
          <p className="mt-3 text-lg text-zinc-400">
            Paste a URL. Get a React component.
          </p>
        </header>

        {/* Converter */}
        <ConverterForm />

        {/* Footer */}
        <footer className="mt-20 pt-8 border-t border-zinc-800 text-center text-sm text-zinc-600">
          <p>
            POC by Tekiyo &mdash; Website to React/Next.js converter
          </p>
        </footer>
      </div>
    </main>
  );
}
