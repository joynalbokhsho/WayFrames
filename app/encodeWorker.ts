import { run } from "./engine";
const fonts = import.meta.glob<string>(
  "../node_modules/@fontsource-variable/montserrat/files/montserrat-*-wght-normal.woff2",
  { query: "?url", import: "default", eager: true },
);
const controller = new AbortController();
self.onmessage = async ({ data }) => {
  if (data.cancel) {
    controller.abort();
    return;
  }
  try {
    await Promise.all(
      Object.values(fonts).map(async (font) => {
        const face = new FontFace("Montserrat Variable", "url(" + font + ")", {
          weight: "100 900",
        });
        (self as any).fonts.add(await face.load());
      }),
    );
    const buffer = await run(
      data.job,
      (progress) => self.postMessage({ progress }),
      controller.signal,
    );
    self.postMessage({ buffer }, { transfer: buffer ? [buffer] : [] });
  } catch (error) {
    self.postMessage({
      error: controller.signal.aborted ? "Export cancelled." : error.message,
    });
  }
};
