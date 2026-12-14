import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

test('theme controls work without storage or IntersectionObserver', () => {
  const attrs = {lang:'ja'};
  const button = {setAttribute(k,v){this[k]=v},addEventListener(k,fn){this[k]=fn}};
  const document = {
    documentElement: {lang:'ja', setAttribute(k,v){attrs[k]=v},getAttribute(k){return attrs[k]}},
    querySelector: () => button, querySelectorAll: () => [],
    addEventListener: (event, callback) => callback()
  };
  runInNewContext(readFileSync(new URL('../assets/js/site.js',import.meta.url),'utf8'), {
    document, window:{location:{pathname:'/ja/'}}, get localStorage(){ throw Error('blocked') }
  });
  button.click();
  assert.equal(attrs['data-theme'],'light');
  assert.match(button['aria-label'],/ダーク/);
});
