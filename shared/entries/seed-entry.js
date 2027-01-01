// Built by build-seed.mjs from the guide's own bookmark v1.2.1 pipeline
// (docs/.vitepress/theme/utils/box.mjs + ugSeedExport.mjs + ugSeedPack.mjs).
// PokeCatchSeed.attach(save) returns the guide's own pickBox output with
// today's Underground seed attached, byte-compatible with the bookmark export.
// The guide-bound box must come from the guide's pickBox: the seed "used"
// indices reference box.mons positions, so any drift between the extension's
// trimmed box and the guide's roster would silently mislabel dispatched teams.
import { pickBox, bookmarkVersion } from '@guide/box.mjs';
import { expandBoxSave, seedForBox, seedRules, seedSources, parisDay, dayMaterial } from '@guide/ugSeedExport.mjs';
import { packTrip, encodeTrip } from '@guide/ugSeedPack.mjs';

// Mirrors ugSeedExportPanel.mjs visible(): four rendered idle bays on the
// Underground exploration screen, mapped to theme keys.
function visibleBays(rules) {
  const board = document.querySelector('#screen-underground.active .ug[data-tab="exp"] [data-ug-bays]');
  if (!board) return [];
  return [0, 1, 2, 3].map(function (i) {
    const cell = board.querySelector('.ug-bay.idle[data-bay="' + i + '"]');
    return rules.themes.find(function (key) {
      return cell && cell.querySelector('.ug-scene.t-' + key);
    });
  });
}

// Same checks as the bookmark, except window.BUILD is not reachable from the
// isolated world: the popup snapshots it into <html data-pcie-build> first.
function attach(rawSave) {
  // The bookmark unpacks packed saves (fmt=2) before picking and projecting.
  const save = expandBoxSave(rawSave);
  const box = pickBox(save);
  box.bookmarkVersion = bookmarkVersion;
  try {
    if (location.origin !== 'https://pokecatch-online.app' || window.top !== window) {
      box.undergroundSeedIssue = 'UNAVAILABLE';
      return box;
    }
    const build = String(document.documentElement.getAttribute('data-pcie-build') || '');
    const scripts = Array.from(document.scripts).filter(function (s) {
      return s.src.startsWith(location.origin + '/bundle/app.');
    });
    if (!build || !scripts.length) {
      box.undergroundSeedIssue = 'UNAVAILABLE';
      return box;
    }
    const source = seedSources.find(function (s) {
      return s.build === build && scripts[0].src === location.origin + s.script;
    });
    if (scripts.length !== 1 || !source) {
      box.undergroundSeedIssue = 'VERSION';
      return box;
    }
    const rules = { ...seedRules, ...source };
    const seed = seedForBox(save, box, parisDay(Date.now()), function () {
      return visibleBays(rules);
    }, rules, dayMaterial);
    box.undergroundSeed = seed;
    if (!seed.shown.length) box.undergroundSeedIssue = 'SCREEN';
    // Skip the optional 20-day undergroundReserve: it adds ~3.6 MB of base64
    // and would push the guide's localStorage copy past its quota. Seed mode
    // only needs today's rows, which are already part of undergroundSeed.
  } catch (error) {
    if (!box.undergroundSeed) {
      const known = ['LOCKED', 'BUSY', 'DATE', 'COUNTER', 'DONE', 'POOL', 'UNAVAILABLE'];
      box.undergroundSeedIssue = error instanceof RangeError && known.includes(error.message)
        ? error.message
        : 'UNAVAILABLE';
    }
  }
  return box;
}

globalThis.PokeCatchSeed = { attach, bookmarkVersion };
