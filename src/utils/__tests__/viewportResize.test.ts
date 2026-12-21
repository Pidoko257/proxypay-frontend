import { classifyDashboardViewport, createResizeDebouncer } from '../viewportResize';

function assert(cond: boolean, msg: string): void {
  if (!cond) throw new Error(`Assertion failed: ${msg}`);
}

assert(classifyDashboardViewport(375) === 'mobile', '375px is mobile');
assert(classifyDashboardViewport(768) === 'tablet', '768px is tablet');
assert(classifyDashboardViewport(1440) === 'desktop', '1440px is desktop');

const debouncer = createResizeDebouncer(() => {}, 50);
debouncer.notify(800);
debouncer.cancel();
console.log('viewportResize tests passed');
