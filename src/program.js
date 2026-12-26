// A WebGL2 program out of two shaders. The driver may work on several at the same time: nobody waits before check() is called.
export const program = (g, vs, fs, name = 'Shader') => {
  const p = g.createProgram(),
    both = [
      [g.VERTEX_SHADER, vs],
      [g.FRAGMENT_SHADER, fs],
    ].map(([kind, text]) => {
      const s = g.createShader(kind);
      g.shaderSource(s, text);
      g.compileShader(s);
      g.attachShader(p, s);
      return s;
    });
  g.linkProgram(p);
  p.check = () => {
    if (!g.getProgramParameter(p, g.LINK_STATUS) && !g.isContextLost())
      throw new Error(name + ': ' + both.map(s => g.getShaderInfoLog(s) || '').join('') + (g.getProgramInfoLog(p) || ''));
    both.forEach(s => g.deleteShader(s));
  };
  return p;
};
