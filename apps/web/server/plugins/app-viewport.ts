import { isAppPath } from "#shared/app-host";
import { withAppViewport } from "#shared/app-viewport";

/** The app's shell is sent with its viewport, so the first thing drawn is already the right size. */
export default defineNitroPlugin((nitroApp) => {
  nitroApp.hooks.hook("render:html", (html, { event }) => {
    if (isAppPath(event.path.split("?")[0] ?? "")) html.head = html.head.map(withAppViewport);
  });
});
