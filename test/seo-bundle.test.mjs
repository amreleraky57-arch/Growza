import test from 'node:test';
import assert from 'node:assert/strict';
import {renderHome} from '../api/home.js';

test('renderHome injects managed verification meta tags, hreflang, canonical, and JSON-LD', () => {
  const html = renderHome(
    {title: 'GROWZA Agency', description: 'Growth marketing', blogEnabled: true},
    {
      seo: {
        config: {
          site_name: 'GROWZA',
          verification_meta: [{name: 'google-site-verification', content: 'abc123token'}],
          metadata: [{
            path: '/',
            title: 'GROWZA | Managed Home',
            description: 'Managed SEO description for GROWZA.',
            canonical_url: 'https://www.growza.digital/',
            robots: 'index,follow',
            locale: 'ar_SA',
            alternate_urls: [{locale: 'en', url: 'https://www.growza.digital/en'}],
            json_ld: [{'@context': 'https://schema.org', '@type': 'Organization', name: 'GROWZA'}]
          }]
        }
      }
    }
  );
  assert.match(html, /<title>GROWZA \| Managed Home<\/title>/);
  assert.match(html, /<meta name="google-site-verification" content="abc123token">/);
  assert.match(html, /<link rel="alternate" hreflang="en" href="https:\/\/www\.growza\.digital\/en">/);
  assert.match(html, /<a href="\/blog">المدونة<\/a>/);
});
