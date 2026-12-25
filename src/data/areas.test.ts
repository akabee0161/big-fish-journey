import { expect, test } from 'vitest';
import { AREA_ORDER, AREAS } from './areas';

test.each(AREA_ORDER)('%s の名前は、ひらがな・カタカナだけ', (area) => {
  expect(AREAS[area].name).toMatch(/^[ぁ-んァ-ヶー]+$/);
});
