import player from '../site/player.html';

export default {
  fetch(request) {
    if (new URL(request.url).pathname !== '/player.html' || request.method !== 'GET') {
      return new Response(null, {status: 404});
    }
    return new Response(player, {headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': "sandbox allow-scripts; default-src 'none'; frame-src about:; script-src 'unsafe-inline' 'unsafe-eval' blob:; style-src 'unsafe-inline' data:; img-src data: blob:; media-src data: blob:; font-src data:; form-action 'none'; base-uri 'none'",
      'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff'
    }});
  }
};
