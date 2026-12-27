export default function Footer() {
  return (
    <footer className="w-full bg-white border-t border-slate-200 text-slate-600">
      <div className="max-w-6xl mx-auto px-5 sm:px-8 lg:px-12 py-6 flex flex-col sm:flex-row items-center justify-between gap-2.5 text-center sm:text-left text-xs sm:text-sm">
        <p className="font-medium text-slate-800">
          created by <span className="font-semibold text-slate-900">@avishkardwivedi</span>
        </p>

        <a
          href="mailto:work.avishkardwivedi17062004@gmail.com"
          className="text-slate-600 hover:text-slate-900 underline-offset-4 hover:underline break-all transition-colors"
        >
          work.avishkardwivedi17062004@gmail.com
        </a>
      </div>
    </footer>
  );
}