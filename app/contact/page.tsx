"use client";

import { useState } from "react";

export default function ContactPage() {
  const [copied, setCopied] = useState(false);
  const email = "work.avishkardwivedi17062004@gmail.com";

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(email);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  return (
    <main className="bg-slate-50 text-slate-900 py-10 px-4">
      <div className="max-w-3xl mx-auto bg-white border border-slate-200 rounded-xl p-6 sm:p-8 shadow-sm space-y-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Contact</h1>
          <p className="text-sm sm:text-base text-slate-600 mt-1">
            Have feedback, questions, or collaboration ideas? Reach out directly below.
          </p>
        </div>

        <div className="border border-slate-200 rounded-lg p-4 sm:p-5 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-wider text-slate-500 font-semibold">
              Developer
            </p>
            <p className="text-sm sm:text-base font-semibold text-slate-900 mt-0.5">
              @avishkardwivedi
            </p>
            <a
              href={`mailto:${email}`}
              className="text-sm text-slate-700 hover:text-slate-900 underline break-all mt-1 inline-block"
            >
              {email}
            </a>
          </div>

          <button
            type="button"
            onClick={handleCopy}
            className="px-4 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold transition cursor-pointer shrink-0"
          >
            {copied ? "Copied!" : "Copy Email"}
          </button>
        </div>
      </div>
    </main>
  );
}