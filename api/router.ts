import { authRouter } from "./auth-router";
import { uploadRouter } from "./upload-router";
import { rqfRouter } from "./rqf-router";
import { createRouter, publicQuery } from "./middleware";

export const appRouter = createRouter({
  ping: publicQuery.query(() => ({ ok: true, ts: Date.now() })),
  auth: authRouter,
  upload: uploadRouter,
  rqf: rqfRouter,
});

export type AppRouter = typeof appRouter;
