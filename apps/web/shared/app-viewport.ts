/**
 * How the office's app sits on a phone: drawn at the screen's own size and kept there.
 *
 * iOS zooms into a field whose text is under 16px and never zooms back out, so signing in left every
 * screen after it slightly too large (Paul, 29 December 2026). `maximum-scale` stops that zoom;
 * `touch-action` on `html.app-screen` (`classical.css`) stops the pinch, which Safari allows whatever
 * the viewport says. `viewport-fit=cover` is what makes `env(safe-area-inset-*)` anything but zero:
 * without it the bottom menu sat under the iPhone's white line.
 *
 * Only for the app's own pages. A visitor of the public site keeps the right to zoom.
 */
export const APP_VIEWPORT =
  "width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover";

/** The same, in the HTML the server sends: `/admin/**` is a bare shell until its code has loaded. */
export const withAppViewport = (head: string): string =>
  head.replace(/<meta name="viewport"[^>]*>/, `<meta name="viewport" content="${APP_VIEWPORT}">`);
