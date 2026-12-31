/** The SVG text cropped to the figure box and sized to the pixels asked for. */
export function cropFigure(
  svg: string,
  box: { x: number; y: number; w: number; h: number },
  px: {
    w: number;
    h: number;
  },
): string {
  const view = `${box.x} ${box.y} ${box.w} ${box.h}`;
  const ns = "http://www.w3.org/2000/svg";
  const root = `<svg xmlns="${ns}" viewBox="${view}" width="${px.w}" height="${px.h}">`;
  return svg.replace(/<svg\b[^>]*>/u, () => root);
}
