import { Suspense } from "react";
import { getHelloMessage } from "@/lib/backend";

export default function Home() {
  return (
    <main className="min-h-screen bg-neutral-950 px-6 py-16 text-neutral-50">
      <section className="mx-auto flex max-w-3xl flex-col gap-6">
        <p className="text-sm uppercase text-emerald-300">__PROJECT_NAME__</p>
        <h1 className="text-4xl font-semibold tracking-normal sm:text-5xl">
          <Suspense fallback="Loading">
            <HelloMessage />
          </Suspense>
        </h1>
      </section>
    </main>
  );
}

// The request runs inside Suspense so the page can be built without a running backend.
async function HelloMessage() {
  return <>{await getHelloMessage()}</>;
}
