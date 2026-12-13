// Measure scene: plain white with a thin black line exactly along the screen's edge, so a photo of
// the phone (next to a ruler) shows precisely where the lit area sits inside the device.
// Used to fill in web/js/holder/params.js (docs/holder/measuring.md).
export default {
  id: 'measure',
  draw(ctx, f) {
    const { w, h } = f;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, w - 2, h - 2);
    ctx.fillStyle = '#9a9a9a';
    ctx.font = `${Math.round(Math.min(w, h) * 0.06)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${f.part} · measure`, w / 2, h / 2);
  },
};
