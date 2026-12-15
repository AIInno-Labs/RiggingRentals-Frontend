import { BrandLogo } from "@/components/brand-logo";
import { LoginForm } from "@/features/auth/components/login-form";
import { COMPANY } from "@/features/documents/company-profile";

const POINTS = [
  "Sales — enquiries, quotes and customers",
  "Workshop — pick, dispatch and returns",
  "Finance — invoices and Xero export",
];

export default function LoginPage() {
  return (
    <div className="flex min-h-screen bg-[#f4f4f5]">
      <aside className="hidden w-[43%] max-w-[620px] shrink-0 flex-col bg-brand-ink px-16 py-14 text-white lg:flex">
        <BrandLogo variant="login" priority className="h-[60px]! w-auto self-start" />
        <div className="my-auto">
          <span className="mb-8 block h-1.5 w-14 rounded-full bg-brand" />
          <h1 className="font-display text-[44px] leading-[1.15] font-semibold tracking-tight xl:text-[52px]">
            Every hire, from enquiry to invoice, in one place.
          </h1>
          <p className="mt-6 max-w-[460px] text-base text-zinc-400">
            Quotes, serials, certificates, dispatch and month-end billing for the Rigging Rentals team.
          </p>
          <ul className="mt-6 space-y-3 text-[15px] text-zinc-100">
            {POINTS.map((p) => (
              <li key={p} className="flex items-center gap-3">
                <span aria-hidden className="size-2 shrink-0 rounded-full bg-brand" />
                {p}
              </li>
            ))}
          </ul>
        </div>
        <a
          href={COMPANY.website}
          target="_blank"
          rel="noreferrer"
          className="self-start font-mono text-sm text-zinc-500 underline-offset-4 transition-colors hover:text-brand hover:underline"
        >
          {COMPANY.website.replace(/^https?:\/\//, "")}
        </a>
      </aside>
      <main className="flex flex-1 flex-col items-center justify-center px-4 py-10">
        <div className="mb-8 lg:hidden">
          <BrandLogo variant="login" priority />
        </div>
        <LoginForm />
      </main>
    </div>
  );
}
