import { createRequire } from 'node:module';

export const liveMilestones = createRequire(import.meta.url)('../../src/data/milestones.json');
