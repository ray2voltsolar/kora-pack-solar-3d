// Yield between fabrication stages so initial scene interaction remains responsive.
export async function runInSlices(ctx,steps) {
  let start=performance.now();
  for (;;) {
    const step=steps.next();
    if (step.done) return step.value;
    if (performance.now()-start>=10) {
      await ctx.breathe();
      start=performance.now();
    }
  }
}
