import { labosSignIn } from "../labos-sign-in/runtime";
import { createCommentRoutes } from "./server";
let routes: ReturnType<typeof createCommentRoutes> | undefined;
/** Lazy and process-local: reads the environment on first request, never during a build. */
export function commentRoutes() { return routes ??= createCommentRoutes({ signIn: labosSignIn() }); }
