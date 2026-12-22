import {createLabosSignIn} from './server';
let signIn: ReturnType<typeof createLabosSignIn> | undefined;
/** Lazy and process-local: reads the environment on first request, never during a build. */
export function labosSignIn() { return signIn ??= createLabosSignIn(); }
