import type { NextConfig } from 'next';
// Next.js and Cloudflare both add inline scripts, and static pages cannot carry a
// per-request nonce, so scripts keep 'unsafe-inline'. Everything else is closed:
// no foreign scripts, plugins, <base>, form targets or framing. Pictures come from
// Blizzard, CurseForge and the CMS, hence https:. Callback routes set a stricter
// policy of their own (src/lib/oauth-callback.ts).
const development = process.env.NODE_ENV === 'development';
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${development ? " 'unsafe-eval'" : ''} https://static.cloudflareinsights.com https://challenges.cloudflare.com`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https:",
  "font-src 'self'",
  `connect-src 'self' https://cloudflareinsights.com${development ? ' ws:' : ''}`,
  "frame-src 'self' https://challenges.cloudflare.com",
  "worker-src 'self' blob:",
  "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'none'",
].join('; ');
const config: NextConfig = {
  outputFileTracingRoot: process.cwd(),
  turbopack: {root: process.cwd()},
  experimental: {cpus: Math.max(1, Math.min(8, Number(process.env.NEXT_BUILD_CPUS) || 2))},
  output: 'standalone', poweredByHeader: false, reactStrictMode: true,
  outputFileTracingIncludes: { '/*': ['./_data/**/*'] },
  async redirects() { return [
    ...['guild','guides','news','mods','donate'].map(p=>({source:`/${p}.html`,destination:`/${p}`,permanent:true})),
    {source:'/guild-apply.html',destination:'/guild/apply',permanent:true},
    {source:'/guild-applications.html',destination:'/guild/applications',permanent:true},
    {source:'/index.html',destination:'/',permanent:true},
  ]; },
  async headers() { return [{ source:'/:path*', headers:[
    {key:'X-Content-Type-Options',value:'nosniff'}, {key:'Referrer-Policy',value:'strict-origin-when-cross-origin'},
    {key:'X-Frame-Options',value:'DENY'}, {key:'Permissions-Policy',value:'camera=(), microphone=(), geolocation=()'},
  ]},
  // HTTPS is already enforced by nginx; without includeSubDomains other hosts keep their own policy.
  ...(development?[]:[{source:'/:path*',headers:[{key:'Strict-Transport-Security',value:'max-age=31536000'}]}]),
  {source:'/((?!callback$|callback\\.html$).*)',headers:[{key:'Content-Security-Policy',value:contentSecurityPolicy}]},
  {source:'/guild/applications',headers:[{key:'X-Robots-Tag',value:'noindex, follow'}]},
  ...['/callback','/callback.html'].map(source=>({source,headers:[{key:'Referrer-Policy',value:'no-referrer'}]})),
  // Only content-fingerprinted, bundled images are immutable. Live CMS media,
  // pages and sync/application endpoints keep their existing cache contracts.
  {source:'/assets/img/optimized/:path*',headers:[{key:'Cache-Control',value:'public, max-age=31536000, immutable'}]},
  {source:'/api/:path*',headers:[{key:'X-Robots-Tag',value:'noindex, nofollow'}]},
  {source:'/site-api/v1/:resource(guild|applications|status|sync|mods)',headers:[{key:'X-Robots-Tag',value:'noindex, nofollow'}]},
  ]; },
};
export default config;
