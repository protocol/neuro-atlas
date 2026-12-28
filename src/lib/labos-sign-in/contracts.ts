/** Browser-safe sign-in state. No member id, token or provider detail reaches the page. */
export type LabosSessionState = {enabled: boolean; signedIn: boolean; name: string | null};
export type LabosEntry = 'signup' | 'signin';
/** The callback window announces completion with this type, on this channel; it carries no data. */
export const LABOS_SIGN_IN_MESSAGE = 'atlas-labos-sign-in';
