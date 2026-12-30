(function (root) {
  'use strict';

  function getDex() {
    return root.PokeCatchTeamDex || { names: {}, nums: {} };
  }

  function normalizeName(value) {
    return String(value == null ? '' : value)
      .normalize('NFKC')
      .toLowerCase()
      .replace(/[^\p{L}\p{N}♀♂]/gu, '');
  }

  function lookupNum(id) {
    const dex = getDex();
    const key = String(id);
    if (Object.prototype.hasOwnProperty.call(dex.nums, key)) return dex.nums[key];
    if (id > 0 && id < 10000) return id;
    return null;
  }

  function resolveSpecies(text) {
    if (text == null) return null;
    const raw = String(text).trim();
    if (!raw) return null;
    const numMatch = /^(?:#|no\.?\s*|编号\s*)?0*(\d{1,6})$/i.exec(raw);
    if (numMatch) {
      const n = Number(numMatch[1]);
      if (n > 0 && Object.prototype.hasOwnProperty.call(getDex().nums, String(n))) return n;
      return null;
    }
    const key = normalizeName(raw);
    if (key) {
      const dex = getDex();
      if (Object.prototype.hasOwnProperty.call(dex.names, key)) {
        const hit = dex.names[key];
        return Array.isArray(hit) ? hit[0] : hit;
      }
    }
    // Game names for the Chinese Nidoran lines omit ♀/♂; allow "尼多兰♀" and the like.
    const untagged = raw.replace(/[♀♂]/g, '');
    if (untagged !== raw) {
      const retryKey = normalizeName(untagged);
      const dex = getDex();
      if (retryKey && Object.prototype.hasOwnProperty.call(dex.names, retryKey)) {
        const hit = dex.names[retryKey];
        return Array.isArray(hit) ? hit[0] : hit;
      }
    }
    return null;
  }

  function extractHints(text) {
    const s = String(text || '');
    const levelMatch = /Lv\.?\s*(\d{1,3})/i.exec(s);
    const rankMatch = /(?:^|[·\s(（])R(\d+)(?![0-9A-Za-z])/i.exec(s);
    // "闪" is a shiny marker only as a standalone token (闪 / 闪光 / 异色),
    // not inside a species name such as 闪电鸟.
    const shiny = /闪光|异色|★|✨/.test(s) ||
      /^闪(?!电)/.test(s) ||
      /(?:[\s·(（\[【])闪(?=$|[\s·)）\]】])/.test(s) ||
      /(?:^|[·\s(（])S(?=$|[·\s)）])/.test(s) ||
      /(?:^|[·\s(（])shiny(?=$|[·\s)）])|^shiny\s/i.test(s);
    return {
      shiny: shiny,
      level: levelMatch ? Math.min(100, Number(levelMatch[1])) : null,
      rank: rankMatch ? Number(rankMatch[1]) : null
    };
  }

  function cleanDecorations(text) {
    let s = String(text || '').trim();
    s = s.replace(/^\s*(?:shiny(?=\s)|闪光|异色|★|✨|闪(?=\s))/i, '');
    s = s.replace(/\s*[@＠][^]*$/, '');
    s = s.replace(/\s*(?:Lv\.?\s*\d{1,3}|R\d+)\s*$/i, '');
    s = s.replace(/[★✨]\s*$/g, '');
    s = s.replace(/[\s·]+(?:闪光?|异色)\s*$/g, '');
    return s.trim();
  }

  function parseSegment(raw, headerLike) {
    const rawText = String(raw == null ? '' : raw).trim();
    if (!rawText) return null;
    const hints = extractHints(rawText);
    const cleaned = cleanDecorations(rawText);
    if (!cleaned) return null;

    const candidates = [];
    const push = value => {
      const v = String(value || '').trim();
      if (v && candidates.indexOf(v) === -1) candidates.push(v);
    };

    push(cleaned);
    if (/^闪(?!光)/.test(cleaned)) push(cleaned.slice(1));

    const parenRe = /[\(（\[【]([^\)）\]】]+)[\)）\]】]/g;
    let match;
    while ((match = parenRe.exec(cleaned))) push(cleanDecorations(match[1]));

    const base = cleaned.replace(/[\(（\[【][^]*$/, '').replace(/\s*(?:Lv\.?\s*\d{1,3}|R\d+)\s*$/i, '').trim();
    push(base);

    cleaned.split('·').forEach(part => push(cleanDecorations(part)));

    let speciesId = null;
    for (const candidate of candidates) {
      speciesId = resolveSpecies(candidate);
      if (speciesId != null) break;
    }

    return {
      raw: rawText,
      speciesId: speciesId,
      hints: hints,
      headerLike: !!headerLike && speciesId == null
    };
  }

  function itemsFromJson(text) {
    let data;
    try {
      data = JSON.parse(text);
    } catch (e) {
      return null;
    }
    let list = null;
    if (Array.isArray(data)) list = data;
    else if (data && typeof data === 'object' && Array.isArray(data.team)) list = data.team;
    else if (data && typeof data === 'object' && Array.isArray(data.mons)) list = data.mons;
    if (!list) return null;
    return list.map(item => {
      if (typeof item === 'string' || typeof item === 'number') return String(item);
      if (item && typeof item === 'object') {
        const value = item.name != null ? item.name : item.zh != null ? item.zh : item.en != null ? item.en :
          item.species != null ? item.species : item.id != null ? item.id : null;
        return value == null ? '' : String(value);
      }
      return '';
    }).filter(Boolean);
  }

  function isCopiedHeader(line, lineCount) {
    if (lineCount < 2) return false;
    // Headers copied from the guide (e.g. "宝可方块首领推荐队 · 铁掌力士 · 酸",
    // "推荐编队 · 胜率 85.0% · 自动替换已开", "Ch.12 · 关都") can contain a
    // species name that is the boss/context, not a team member.
    if (/^(?:宝可方块首领推荐队|推荐编队|推荐队|糖果工厂推荐队|世界首领|挖矿一图流|Mining One-Page|Ch\.|队伍)/i.test(line)) return true;
    // Generic guide header: dot-separated caption with no "/" team delimiter
    // and no parenthesized level/rank hints.
    if (/·/.test(line) && !/[\/／]/.test(line) && !/\([^)]*\)|（[^）]*）/.test(line)) return true;
    return false;
  }

  function parseTeamText(text) {
    const input = String(text == null ? '' : text).trim();
    const tokens = [];
    if (!input) return { tokens: tokens };

    let parts = null;
    if (/^[\[{]/.test(input)) {
      parts = itemsFromJson(input);
      if (parts) {
        parts.forEach(part => {
          const token = parseSegment(part, false);
          if (token) tokens.push(token);
        });
        return { tokens: tokens };
      }
    }

    const lines = input.replace(/\r\n?/g, '\n').split('\n');
    let previous = null;
    let firstNonEmpty = true;
    for (let i = 0; i < lines.length; i++) {
      let line = lines[i].trim();
      if (!line) continue;
      if (firstNonEmpty) {
        firstNonEmpty = false;
        if (isCopiedHeader(line, lines.length)) continue;
      }

      if (/^Shiny\s*[:：]\s*Yes/i.test(line)) {
        if (previous) previous.hints.shiny = true;
        continue;
      }
      if (/^(?:Ability|Level|EVs|IVs|Tera Type|Nature|Happiness|Item)\s*[:：]/i.test(line) || /^[-–—]\s+\S/.test(line)) {
        continue;
      }

      line = line.replace(/^\s*(?:[-*•·–—]|\d{1,2}\s*[.)、]|[①-⑳])\s*/, '');

      const colon = /^(?:第\s*\d+\s*轮|round\s*\d+|轮\s*\d+)\s*[:：]/i.exec(line);
      if (colon) line = line.slice(colon[0].length).trim();
      else {
        const simpleColon = /^([^\/／,，、;；|]{1,24})[:：]\s*([^]*)$/.exec(line);
        if (simpleColon) line = simpleColon[2].trim();
      }
      if (!line) continue;

      const lineParts = line.split(/[\/／,，、;；|\t]+/).map(s => s.trim()).filter(Boolean);
      const headerLike = lineParts.length === 1 && /·/.test(line);
      for (const part of lineParts) {
        const token = parseSegment(part, headerLike);
        if (token) {
          tokens.push(token);
          previous = token;
        }
      }
    }
    return { tokens: tokens };
  }

  function planImport(tokens, save, maxSize, context) {
    const limit = Math.max(1, Number(maxSize) || 6);
    const owned = save && Array.isArray(save.mons)
      ? save.mons.filter(m => m && m.uid != null && m.id != null && !m.lent)
      : [];
    const busy = new Set();
    const underSlots = (save && save.under && save.under.slots) || [];
    underSlots.forEach(slot => (slot.mons || []).forEach(m => { if (m && m.uid != null) busy.add(m.uid); }));
    ((save && save.pension && save.pension.mons) || []).forEach(item => {
      const m = item && item.mon;
      if (m && m.uid != null) busy.add(m.uid);
    });
    ((save && save.trades) || []).forEach(tr => { if (tr && tr.mon && tr.mon.uid != null) busy.add(tr.mon.uid); });
    const awayReg = save && save.link ? save.link.to : null;

    const used = new Set();
    const rows = [];
    let okCount = 0;

    for (const token of tokens) {
      if (token.headerLike && token.speciesId == null) continue;
      const baseRow = { token: token, chosen: null, candidates: [], fallback: false, note: '' };
      if (token.speciesId == null) {
        rows.push(Object.assign(baseRow, { status: 'unrecognized', message: '未识别该名称' }));
        continue;
      }
      if (okCount >= limit) {
        rows.push(Object.assign(baseRow, { status: 'over', message: '超出队伍上限' }));
        continue;
      }

      const sid = token.speciesId;
      const available = owned.filter(m => !used.has(m.uid));
      let pool = available.filter(m => Number(m.id) === sid);
      let fallback = false;
      if (!pool.length) {
        const num = lookupNum(sid);
        if (num != null) {
          const alt = available.filter(m => Number(m.id) !== sid && lookupNum(Number(m.id)) === num);
          if (alt.length) {
            pool = alt;
            fallback = true;
          }
        }
      }
      if (!pool.length) {
        const ownedSame = owned.some(m => Number(m.id) === sid);
        rows.push(Object.assign(baseRow, {
          status: ownedSame ? 'used' : 'missing',
          message: ownedSame ? '没有更多可用个体' : '电脑中没有这只宝可梦'
        }));
        continue;
      }

      const shinyWanted = token.hints && token.hints.shiny;
      const scored = pool.map(m => {
        const isBusy = busy.has(m.uid);
        const isAway = !!awayReg && m.reg === awayReg;
        return {
          uid: m.uid,
          id: Number(m.id),
          level: Number(m.level) || 0,
          rank: Number(m.rank) || 0,
          shiny: !!m.shiny,
          fav: !!m.fav,
          busy: isBusy,
          away: isAway,
          fallback: Number(m.id) !== sid,
          caughtAt: Number(m.caughtAt) || 0,
          key: [
            isBusy ? 0 : 1,
            isAway ? 0 : 1,
            shinyWanted && m.shiny ? 1 : 0,
            Number(m.rank) || 0,
            Number(m.level) || 0,
            m.shiny ? 1 : 0,
            m.fav ? 1 : 0,
            Number(m.caughtAt) || 0
          ]
        };
      });
      scored.sort((a, b) => {
        for (let i = 0; i < a.key.length; i++) {
          if (a.key[i] !== b.key[i]) return b.key[i] - a.key[i];
        }
        return 0;
      });
      const candidates = scored.slice(0, 8);
      const chosen = candidates[0];
      used.add(chosen.uid);
      okCount++;
      rows.push(Object.assign(baseRow, {
        status: 'ok',
        chosen: chosen,
        candidates: candidates,
        fallback: chosen.fallback,
        note: chosen.fallback ? '使用同编号形态 #' + chosen.id : ''
      }));
    }

    return {
      rows: rows,
      maxSize: limit,
      okCount: okCount,
      context: context || ''
    };
  }

  const api = {
    normalizeName: normalizeName,
    resolveSpecies: resolveSpecies,
    lookupNum: lookupNum,
    parseTeamText: parseTeamText,
    planImport: planImport
  };
  root.PokeCatchTeamCore = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
