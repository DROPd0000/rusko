// Runs the live-label model in the background (a Web Worker), so preparing it never freezes the camera.
// In:  {id, px: ArrayBuffer of a 300x300 RGBA picture}   Out: {progress} | {ready} | {error} | {id, preds}
const SIZE = 300; // the model's own input size; using it also avoids preparing the model twice
const WEIGHTS = 18000000; // rough download size, for the percentage
let model = null;

// Count downloaded bytes as the model's files arrive.
const realFetch = self.fetch.bind(self);
let got = 0;
self.fetch = async (...args) => {
  const r = await realFetch(...args);
  if (!r.ok || !r.body) return r;
  const reader = r.body.getReader();
  const body = new ReadableStream({ async pull(c) {
    const { done, value } = await reader.read();
    if (done) return c.close();
    got += value.length; postMessage({ progress: Math.min(100, Math.round(got / WEIGHTS * 100)) });
    c.enqueue(value);
  }, cancel(e) { return reader.cancel(e); } });
  return new Response(body, { status: r.status, headers: r.headers });
};

async function start({ tfjs, coco }) {
  importScripts(tfjs, coco);
  await tf.ready();
  if (tf.getBackend() !== 'webgl') throw new Error('no WebGL in worker'); // the page then loads the model itself
  model = await cocoSsd.load({ base: 'lite_mobilenet_v2' });
  postMessage({ ready: true });
}
self.onmessage = async ({ data }) => {
  if (data.tfjs) return start(data).catch(e => postMessage({ error: String(e && e.message || e) }));
  let preds = [];
  try { preds = await model.detect(new ImageData(new Uint8ClampedArray(data.px), SIZE, SIZE), 8, 0.55); }
  catch (e) { console.warn(e); }
  postMessage({ id: data.id, preds });
};
