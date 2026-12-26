// A packed file, fetched and unpacked inside a worker. If the connection fails it is tried again. say: how many bytes of how many
// have arrived
const load = async (url, f) => {
  for (let t = 1; ; t++)
    try {
      const r = await fetch(url, { cache: 'no-cache' });
      if (!r.ok) throw new Error(`${r.status} ${url}`);
      return await f(r);
    } catch (e) {
      if (t > 2) throw e;
      await new Promise(f => setTimeout(f, 600 * t));
    }
};
export const blob = url => load(url, r => r.blob()),
  unzip = async b => new Uint8Array(await new Response(b.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()),
  fetched = (url, say = () => {}) =>
    load(url, r => {
      const all = +r.headers.get('content-length') || 0;
      let n = 0,
        said = 0;
      return unzip(
        r.body.pipeThrough(
          new TransformStream({
            transform(q, c) {
              n += q.length;
              if (n - said > all / 40 || n >= all) say((said = n), Math.max(n, all));
              c.enqueue(q);
            },
          }),
        ),
      );
    });
