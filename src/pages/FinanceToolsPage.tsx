import { Link } from 'react-router-dom';
import { ArrowRight, Calculator, ExternalLink, Percent, Scale, Wallet } from 'lucide-react';
import { Seo, SITE_URL } from '@/components/Seo';
import { Breadcrumbs, breadcrumbJsonLd } from '@/components/ui/Breadcrumbs';

const LIVE_FINANCE_TOOLS = [
  {
    icon: Wallet,
    title: 'Student Budget Planner',
    desc: 'Track monthly allowance, hostel/mess costs, books, and savings targets locally on your device.',
    href: '/academic-tools/budget-planner',
  },
  {
    icon: Percent,
    title: 'Percentage & Discount Calculator',
    desc: 'Quickly calculate percentage increases, discounts, fee splits, and exam score ratios.',
    href: '/academic-tools/percentage-calculator',
  },
  {
    icon: Scale,
    title: 'Unit & Value Converter',
    desc: 'Fast offline conversions for everyday study, lab, and everyday math.',
    href: '/academic-tools/unit-converter',
  },
];

export default function FinanceToolsPage() {
  return (
    <div className="noise-bg">
      <Seo
        title="Student Finance & Money Tools"
        description="Practical budgeting, percentage, and everyday finance calculators for students."
        path="/finance-tools"
        jsonLd={breadcrumbJsonLd([{ label: 'Finance Tools' }], SITE_URL)}
      />
      <div className="mx-auto max-w-5xl px-4 sm:px-6 pt-3 sm:pt-5">
        <Breadcrumbs items={[{ label: 'Finance Tools' }]} />
      </div>
      <header className="mx-auto max-w-5xl px-4 sm:px-6 pt-3 pb-4">
        <h1 className="text-2xl sm:text-3xl font-semibold">Student Finance &amp; Budget Tools</h1>
        <p className="mt-1.5 text-sm text-navy-500 dark:text-ink-400 max-w-2xl">
          Manage hostel budgets, calculate discounts and percentages, or jump straight to our full EMI, SIP, and GST suite.
        </p>
      </header>

      <main className="mx-auto max-w-5xl px-4 sm:px-6 pb-8 sm:pb-12 space-y-4">
        <div className="grid gap-3 sm:grid-cols-3">
          {LIVE_FINANCE_TOOLS.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                to={item.href}
                className="glass-card-premium group flex flex-col justify-between rounded-[18px] p-4 transition-all hover:-translate-y-0.5 hover:border-[#168cff]/50"
              >
                <div>
                  <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-[11px] bg-gradient-to-br from-[#2699ff] to-[#0878ed] text-white">
                    <Icon size={17} />
                  </div>
                  <h2 className="text-sm font-semibold text-navy-900 group-hover:text-[#0878ed] dark:text-[#f5f6fa] dark:group-hover:text-[#3ba0ff]">
                    {item.title}
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-navy-500 dark:text-[#9298a8]">
                    {item.desc}
                  </p>
                </div>
                <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#0878ed] dark:text-[#3ba0ff]">
                  Open tool <ArrowRight size={12} />
                </span>
              </Link>
            );
          })}
        </div>

        <a
          href="https://allroundercalculator.pages.dev"
          target="_blank"
          rel="noopener noreferrer"
          className="glass-hero-surface flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-[20px] p-5 transition-all hover:border-[#168cff]/50"
        >
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#2699ff] to-[#0878ed] text-white">
              <Calculator size={19} />
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#0878ed] dark:text-[#3ba0ff]">
                Sister App · EMI · SIP · GST · Loans
              </p>
              <h2 className="text-base font-semibold text-navy-900 dark:text-white">
                Need EMI, SIP, Compound Interest, or GST calculators?
              </h2>
              <p className="mt-0.5 text-xs text-navy-500 dark:text-[#b7bfd3]">
                Open ALLROUNDER CALCULATOR for our complete free financial calculator suite.
              </p>
            </div>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-gradient-to-br from-[#2699ff] to-[#0878ed] px-4 py-2 text-xs font-semibold text-white">
            Open Calculator <ExternalLink size={13} />
          </span>
        </a>
      </main>
    </div>
  );
}
