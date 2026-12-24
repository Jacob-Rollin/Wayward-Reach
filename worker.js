// Static asset server for the published Wayward Reach build.
export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response('Method not allowed', { status: 405 });
    }

    const asset = await env.ASSETS.fetch(request);

    if (url.pathname.startsWith('/assets/') && asset.ok) {
      const headers = new Headers(asset.headers);
      headers.set('Cache-Control', 'public, max-age=31536000, immutable');
      return new Response(asset.body, { status: asset.status, headers });
    }

    if (asset.status === 404 && !url.pathname.split('/').pop()?.includes('.')) {
      const fallback = new URL('/', url);
      return env.ASSETS.fetch(new Request(fallback, request));
    }

    return asset;
  },
};
