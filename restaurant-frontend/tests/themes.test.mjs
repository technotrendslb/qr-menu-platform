import assert from 'node:assert/strict';
import { themes, resolveTheme, colorFields } from '../src/themes.js';
for (const key of Object.keys(themes)) {
 const colors=resolveTheme({theme_preset:key});
 assert.equal(Object.keys(colors).length,Object.keys(colorFields).length);
 for(const value of Object.values(colors)) assert.match(value,/^#[\da-f]{6}$/i);
 assert.deepEqual(colors,themes[key].colors);
}
assert.equal(resolveTheme({theme_preset:'ocean',color_hero:'#123456'}).hero,'#123456');
assert.equal(resolveTheme({theme_preset:'ocean',color_hero:''}).hero,themes.ocean.colors.hero);
assert.equal(resolveTheme({theme_preset:'ocean',color_primary:'bad'}).primary,themes.ocean.colors.primary);
assert.equal(resolveTheme({theme_color:'#123456'}).primary,'#123456');
assert.deepEqual(resolveTheme({theme_preset:'unknown'}),themes.garden.colors);
console.log('PASS: all theme presets, independent component overrides, reset, legacy color and invalid color fallback');
