import type { App } from "nsh/test";

export type CoreCommand = { name: string; args: unknown };

/// Sends one core event through the test host's `event` channel.
export async function emit(
  app: App,
  name: string,
  data: unknown = null,
): Promise<void> {
  await app.host.send("event", { name, data });
}

/// The commands the screen sent to the core, in order.
export function commands(app: App): CoreCommand[] {
  return (app.host.posts() as { name: string; data: any }[])
    .filter((post) => post.name === "command" && post.data)
    .map((post) => ({
      name: post.data.name as string,
      args: post.data.args as unknown,
    }));
}
