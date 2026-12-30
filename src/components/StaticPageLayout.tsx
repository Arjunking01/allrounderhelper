import type { ReactNode } from 'react';
import { Seo, SITE_URL } from '@/components/Seo';
import { Breadcrumbs, breadcrumbJsonLd } from '@/components/ui/Breadcrumbs';
import { Logo } from '@/components/ui/Logo';

interface Props {
  title: string;
  description: string;
  path: string;
  showLogo?: boolean;
  /** `full` shows the complete lockup with wordmark (large brand page); default is the compact emblem. */
  logoVariant?: 'mark' | 'full';
  children: ReactNode;
}

export function StaticPageLayout({ title, description, path, showLogo = false, logoVariant = 'mark', children }: Props) {
  return (
    <div className="noise-bg">
      <Seo title={title} description={description} path={path} jsonLd={breadcrumbJsonLd([{ label: title }], SITE_URL)} />
      <div className="mx-auto max-w-3xl px-4 sm:px-6 pt-3 sm:pt-5">
        <Breadcrumbs items={[{ label: title }]} />
      </div>
      <div className="mx-auto max-w-3xl px-4 sm:px-6 pt-4 pb-8 sm:py-8">
        <div className="glass-card-premium rounded-[22px] p-5 sm:p-7">
          {showLogo && <Logo variant={logoVariant} size={logoVariant === 'full' ? 140 : 48} className="mb-4" />}
          <h1 className="text-2xl sm:text-3xl font-semibold mb-5">{title}</h1>
          <div className="prose-content space-y-5 text-sm sm:text-base text-navy-600 dark:text-ink-300 leading-relaxed">
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
