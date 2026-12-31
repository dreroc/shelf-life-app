import { Link } from "wouter";
import { ShellHeader } from "../components/ShellHeader";

export default function Privacy() {
  return (
    <div className="min-h-screen bg-[#F6F4EE] text-[#0D0D0D]">
      <ShellHeader />
      <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <p className="font-mono-tech text-[11px] font-semibold uppercase tracking-[0.2em] text-[#FF3B1F]">
          Privacy
        </p>
        <h1 className="mt-2 font-display text-4xl font-bold uppercase">SHELF LIFE privacy policy</h1>
        <p className="mt-4 text-sm leading-6 text-[#544F46]">
          Last updated: December 30, 2026. This page describes how the SHELF LIFE web, iOS, and Android apps handle information.
        </p>

        <section className="mt-8 space-y-3 text-sm leading-6">
          <h2 className="font-display text-xl font-bold uppercase">What we store</h2>
          <p>
            SHELF LIFE keeps your shelves, recipes, favorites, and cabinet scan history on the hosted backend, separated by a random device ID stored on this browser or phone. There is no account login in v1.
          </p>
          <p>
            Cabinet photos and dish photos you upload are sent to the backend so they can be saved and, for scans, analyzed. Photos may be stored in the database, on local disk, Vercel Blob, or an S3-compatible bucket depending on how the owner deploys the app.
          </p>
        </section>

        <section className="mt-8 space-y-3 text-sm leading-6">
          <h2 className="font-display text-xl font-bold uppercase">AI processing</h2>
          <p>
            Cabinet scanning and some recipe import or search fallbacks send text and, for scans, the photo to a configured OpenAI-compatible vision/LLM provider such as OpenAI or xAI. Those providers process the request under their own terms.
          </p>
        </section>

        <section className="mt-8 space-y-3 text-sm leading-6">
          <h2 className="font-display text-xl font-bold uppercase">Camera and photos</h2>
          <p>
            The scanner uses the camera or photo library only when you start a scan or upload a dish photo. Images are compressed on device before upload.
          </p>
        </section>

        <section className="mt-8 space-y-3 text-sm leading-6">
          <h2 className="font-display text-xl font-bold uppercase">Contact</h2>
          <p>
            Questions about this policy can be sent to the app owner at the support address listed on the store listing.
          </p>
        </section>

        <Link href="/" className="mt-10 inline-block font-mono-tech text-xs font-bold uppercase tracking-widest text-[#FF3B1F]">
          Back to shelves
        </Link>
      </main>
    </div>
  );
}
