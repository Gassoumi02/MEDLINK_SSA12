import { test as base, expect } from '@playwright/test';
import { attachCollectors, setCurrentTest } from './collect';

/**
 * `test` with the console / network collector on the default `page`, and the current test title
 * recorded for pages opened through newSession / savedSession.
 */
export const test = base.extend<{ collect: void }>({
  collect: [
    async ({ page }, use, info) => {
      setCurrentTest(`${info.file.split(/[\\/]/).pop()} > ${info.titlePath.slice(1).join(' > ')}`);
      attachCollectors(page, 'default');
      await use();
    },
    { auto: true },
  ],
});

export { expect };
