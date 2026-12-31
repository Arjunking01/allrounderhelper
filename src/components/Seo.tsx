import { Helmet } from 'react-helmet-async';

interface SeoProps {
  title: string;
  description: string;
  path: string;
  keywords?: string;
  type?: 'website' | 'article';
  jsonLd?: Record<string, unknown> | Record<string, unknown>[];
  /** Set true for pages with no unique crawlable content: personal dashboards, settings,
   *  or any page whose real content is client-side-only state (localStorage). Keeps them
   *  out of the index without breaking direct navigation for users. */
  noindex?: boolean;
}

// Canonical production origin. Also used in index.html, sitemap.xml and robots.txt - change all together.
const SITE_URL = 'https://allrounderhelper.vercel.app';
const OG_IMAGE = `${SITE_URL}/icons/og-cover.png`;
const SITE_NAME = 'ALLROUNDER HELPER';

export function Seo({
  title,
  description,
  path,
  keywords,
  type = 'website',
  jsonLd,
  noindex = false,
}: SeoProps) {
  const url = `${SITE_URL}${path}`;
  const fullTitle = title.includes(SITE_NAME) ? title : `${title} | ${SITE_NAME}`;
  const passedLd = jsonLd ? (Array.isArray(jsonLd) ? jsonLd : [jsonLd]) : [];

  const hasAppSchema = passedLd.some(
    (s) => s['@type'] === 'WebApplication' || s['@type'] === 'SoftwareApplication'
  );

  const autoAppSchema: Record<string, unknown>[] =
    !noindex && !hasAppSchema
      ? [
          {
            '@context': 'https://schema.org',
            '@type': 'WebApplication',
            name: fullTitle,
            url,
            description,
            applicationCategory: 'EducationalApplication',
            operatingSystem: 'Android, Web, iOS',
            inLanguage: 'en-IN',
            isAccessibleForFree: true,
            offers: {
              '@type': 'Offer',
              price: '0',
              priceCurrency: 'INR',
            },
          },
        ]
      : [];

  const ldArray = [...autoAppSchema, ...passedLd];

  return (
    <Helmet>
      <title>{fullTitle}</title>
      <meta name="description" content={description} />
      {keywords && <meta name="keywords" content={keywords} />}
      <link rel="canonical" href={url} />
      {noindex && <meta name="robots" content="noindex, follow" />}
      <meta property="og:title" content={fullTitle} />
      <meta property="og:description" content={description} />
      <meta property="og:type" content={type} />
      <meta property="og:locale" content="en_IN" />
      <meta property="og:url" content={url} />
      <meta property="og:site_name" content={SITE_NAME} />
      <meta property="og:image" content={OG_IMAGE} />
      <meta property="og:image:width" content="1200" />
      <meta property="og:image:height" content="630" />
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:image" content={OG_IMAGE} />
      <meta name="twitter:title" content={fullTitle} />
      <meta name="twitter:description" content={description} />
      {ldArray.map((schema, i) => (
        <script key={i} type="application/ld+json">
          {JSON.stringify(schema)}
        </script>
      ))}
    </Helmet>
  );
}

export { SITE_URL, SITE_NAME };
