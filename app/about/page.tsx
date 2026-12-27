export default function AboutPage() {
  return (
    <main className="bg-slate-50 text-slate-900 py-10 px-4">
      <div className="max-w-3xl mx-auto bg-white border border-slate-200 rounded-xl p-6 sm:p-8 shadow-sm space-y-4">
        <h1 className="text-2xl font-bold tracking-tight">About Us</h1>
        <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
          This tool converts any uploaded photo—including sideways iPhone HEIC files, PNGs, and
          WebP images—into a centered <strong>4:6 portrait</strong> JPEG compressed strictly under{" "}
          <strong>2 MB</strong>.
        </p>
        <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
          All decoding, EXIF orientation normalization, cropping, and compression happen{" "}
          <strong>100% locally in your browser</strong> using HTML5 Canvas and WebAssembly, ensuring
          zero server latency and complete photo privacy.
        </p>
      </div>
    </main>
  );
}