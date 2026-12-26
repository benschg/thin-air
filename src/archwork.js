// Fetches the finer nets of the arches and unpacks them, beside the picture.
import { unpack } from './arch.js';
onmessage = async ({ data }) => {
  try {
    const N = await unpack(...data);
    postMessage({ N }, { transfer: N.flat().flatMap(n => [n.v.buffer, n.i.buffer]) });
  } catch (x) {
    postMessage({ bad: String(x.stack || x) });
  }
};
