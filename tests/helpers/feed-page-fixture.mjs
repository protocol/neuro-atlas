import { createHash } from 'node:crypto';

const escape = text => text.replaceAll('<!--', '\\u003c!--').replaceAll('</', '<\\/').replaceAll('\u2028', '\\u2028').replaceAll('\u2029', '\\u2029');
const block = (id, text) => `<script type="application/json" id="${id}">${escape(text)}</script>`;
export function feedPage(feed, path, overrides = {}) {
  const text = typeof feed === 'string' ? feed : JSON.stringify(feed, null, 2) + '\n';
  const meta = { feed: path, sha256: createHash('sha256').update(text).digest('hex'), bytes: Buffer.byteLength(text), generated: '2026-11-30', schemaVersion: 1, ...overrides };
  return { text, html: `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<title>Feed</title>\n</head>\n<body>\n<h1>Feed</h1>\n${block('meta', JSON.stringify(meta, null, 2) + '\n')}\n${block('feed', text)}\n</body>\n</html>\n` };
}
export const lookupResponse = (url = 'https://acct.r2.cloudflarestorage.com/static-pages/abc/page.html.gz?sig=1') => Response.json({ data: { publishedStaticPageByName: { contentUrl: url } } });
export const htmlResponse = html => new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8' } });
export function pageFetcher(html, calls = []) {
  return async (url, options) => {
    calls.push({ url, options });
    if (url === 'https://api.artio.so/v1/graphql') return lookupResponse();
    return typeof html === 'function' ? html() : htmlResponse(html);
  };
}
export function feedFilesPage(files, paths, overrides = {}) {
  const entries = Object.fromEntries(Object.entries(files).map(([id, text]) => [id, { path: paths[id], sha256: createHash('sha256').update(text).digest('hex'), bytes: Buffer.byteLength(text) }]));
  const meta = { feed: 'publications', generated: '2026-11-30T09:18:43Z', cycle: '2026-11-30T03:00:00+00:00', schemaVersion: 2, files: entries, ...overrides };
  const blocks = Object.entries(files).map(([id, text]) => block(id, text)).join('\n');
  return `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<title>Feed</title>\n</head>\n<body>\n<h1>Feed</h1>\n${block('meta', JSON.stringify(meta, null, 2) + '\n')}\n${blocks}\n</body>\n</html>\n`;
}
