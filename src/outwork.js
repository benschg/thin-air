// Fetches the country outside and makes it ready, beside the picture.
import { make } from './outside.js';
let has;
const inner = new Promise(ok => (has = ok));
onmessage = async ({ data: d }) => {
  if (d.inner) return has(d.inner);
  try {
    const [o, T] = await make(d, inner, k => postMessage({ k }));
    postMessage({ o }, T);
  } catch (x) {
    postMessage({ bad: String(x.stack || x) });
  }
};
