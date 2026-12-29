// Loaded into the profiled app by scripts/graph-profile.py (DYLD_INSERT_LIBRARIES):
// prints when each frame's drawable was taken and shown, how long the CPU spent
// encoding it and how long the GPU drew it.
#import <Metal/Metal.h>
#import <QuartzCore/QuartzCore.h>
#import <objc/runtime.h>
#include <sys/time.h>
#include <stdlib.h>

static double now(void) {
  struct timeval t;
  gettimeofday(&t, NULL);
  return t.tv_sec + t.tv_usec / 1e6;
}

static IMP next_drawable, command_buffer, commit;
static char born;

static id swapped_drawable(id self, SEL sel) {
  double from = now();
  id<CAMetalDrawable> drawable = ((id (*)(id, SEL))next_drawable)(self, sel);
  fprintf(stderr, "PROF wait %.6f %.3f\n", from, (now() - from) * 1000);
  // The window and the graph's own surface present apart; their widths tell
  // them apart.
  int wide = (int)((CAMetalLayer *)self).drawableSize.width;
  if (drawable) [drawable addPresentedHandler:^(id<MTLDrawable> d) {
    if (d.presentedTime > 0) fprintf(stderr, "PROF present %.6f %d\n", d.presentedTime, wide);
  }];
  return drawable;
}

static void swapped_commit(id self, SEL sel) {
  NSNumber *from = objc_getAssociatedObject(self, &born);
  // A delay of a known length, to check that it shows up where it was put.
  const char *delay = getenv("ATLAS_PROFILE_ENCODE_DELAY_MS");
  if (delay)
    for (double until = now() + atof(delay) / 1000; now() < until;) {
    }
  if (from) {
    double began = from.doubleValue;
    fprintf(stderr, "PROF encode %.6f %.3f\n", began, (now() - began) * 1000);
    [(id<MTLCommandBuffer>)self addCompletedHandler:^(id<MTLCommandBuffer> done) {
      fprintf(stderr, "PROF gpu %.6f %.3f\n", began, (done.GPUEndTime - done.GPUStartTime) * 1000);
    }];
  }
  ((void (*)(id, SEL))commit)(self, sel);
}

static id swapped_buffer(id self, SEL sel) {
  id buffer = ((id (*)(id, SEL))command_buffer)(self, sel);
  objc_setAssociatedObject(buffer, &born, @(now()), OBJC_ASSOCIATION_RETAIN);
  if (!commit) {
    Method m = class_getInstanceMethod([buffer class], @selector(commit));
    commit = method_setImplementation(m, (IMP)swapped_commit);
  }
  return buffer;
}

__attribute__((constructor)) static void hook(void) {
  @autoreleasepool {
    Method m = class_getInstanceMethod([CAMetalLayer class], @selector(nextDrawable));
    next_drawable = method_setImplementation(m, (IMP)swapped_drawable);
    id<MTLCommandQueue> queue = [MTLCreateSystemDefaultDevice() newCommandQueue];
    m = class_getInstanceMethod([queue class], @selector(commandBuffer));
    command_buffer = method_setImplementation(m, (IMP)swapped_buffer);
  }
}
