import {createMatjariBridge} from '../server/matjari.mjs';

let cachedSeo = null;
let lastGoodSeo = null;
let expires = 0;

async function fetchPublishedSeo(env = process.env) {
  if (Date.now() < expires && cachedSeo) return cachedSeo;
  try {
    const bridge = createMatjariBridge(env, {fetcher: (u, init) => fetch(u, {...init, signal: AbortSignal.timeout(2200)})});
    const result = await bridge.seo();
    if (result?.published && result.config) {
      cachedSeo = result.config;
      lastGoodSeo = result.config;
      expires = Date.now() + 15000;
      return cachedSeo;
    }
  } catch {
    expires = Date.now() + 3000;
  }
  return lastGoodSeo;
}

export default async function seoFiles(req, res) {
  if (!['GET', 'HEAD'].includes(req.method)) {
    res.writeHead(405);
    res.end();
    return;
  }
  const url = new URL(req.url, 'https://' + (req.headers.host || 'www.growza.digital'));
  const filePath = url.searchParams.get('path') || url.pathname;
  if (!filePath || filePath.includes('..') || filePath.includes('\\')) {
    res.writeHead(404, {'Content-Type': 'text/plain; charset=utf-8'});
    res.end('Not Found');
    return;
  }

  const config = await fetchPublishedSeo(process.env);
  if (filePath === '/robots.txt') {
    const body = config?.robots_txt || 'User-agent: *\nAllow: /\nSitemap: https://www.growza.digital/sitemap.xml\n';
    res.writeHead(200, {'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=300'});
    res.end(req.method === 'HEAD' ? undefined : body);
    return;
  }
  if (filePath === '/llms.txt' && config?.llms_txt) {
    res.writeHead(200, {'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=300'});
    res.end(req.method === 'HEAD' ? undefined : config.llms_txt);
    return;
  }
  if (filePath === '/llms-full.txt' && config?.llms_full_txt) {
    res.writeHead(200, {'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=300'});
    res.end(req.method === 'HEAD' ? undefined : config.llms_full_txt);
    return;
  }

  const techFile = config?.technical_files?.find?.(f => f.enabled && f.path === filePath);
  if (techFile) {
    res.writeHead(200, {'Content-Type': techFile.mime_type || 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=300'});
    res.end(req.method === 'HEAD' ? undefined : techFile.content);
    return;
  }

  res.writeHead(404, {'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store'});
  res.end('Not Found');
}
