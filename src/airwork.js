// The light of the sky, worked out beside the picture. at() is no thing that can be sent, it is made anew over there
import { makeAir } from './air.js';
onmessage = e => postMessage({ ...makeAir(...e.data), at: null });
