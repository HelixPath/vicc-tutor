// M1 placeholder shell. The wizard UI arrives in M2.
export function App() {
  return (
    <div className="min-h-screen flex flex-col bg-white text-slate-900">
      <main className="flex-1 p-6 max-w-3xl mx-auto">
        <h1 className="text-2xl font-semibold">VICC Oncogenicity Tutor</h1>
        <p className="mt-2">Rules engine ready. The step-by-step wizard is coming in the next milestone.</p>
      </main>
      <footer className="border-t border-slate-300 p-3 text-sm text-slate-700 text-center">
        Teaching tool. Not for clinical sign-out. Final classification is made by the signing molecular
        pathologist.
      </footer>
    </div>
  );
}
