// The language of everything on screen. The game is written in English throughout; where a text
// reaches the page it is looked up in the words of the chosen language (js/language-tr.js) and
// shown in that. So rules never depend on the language, two friends may each play in their own,
// and it can be changed in the middle of a match. A text without a translation stays English and
// is listed in Language.missing.
//
// A key may hold places for what changes: {n} and {m} are numbers, {a} to {d} anything, which is
// translated in its turn, {q} a title that stays as it is. A text of several sentences without a key of its own goes sentence by
// sentence, and a list ("60 wood, 20 stone") part by part.
const Language = (() => {
    const KEY = 'medieval-days-language';
    const NAMES = { en: 'English', tr: 'Türkçe' };
    const books = {};                       // language: { exact, patterns }
    const shown = new Map(), missing = new Set();
    let current = 'en';

    function add(language, words) {
        const exact = new Map(), patterns = [];
        for (const [english, text] of Object.entries(words)) {
            if (!/\{[a-dnmq]\}/.test(english)) { exact.set(english.toLowerCase(), [english, text]); continue; }
            const places = [];
            const source = english.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{([a-dnmq])\}/g, (_, place) => {
                places.push(place);
                return place === 'n' || place === 'm' ? '([\\d.,:+-]+)' : '((?:(?![.!?] ).)+?)';
            });
            patterns.push({ test: new RegExp(`^${source}$`, 'i'), places, text, weight: english.replace(/\{.\}/g, '').length });
        }
        // The one that says the most itself goes first.
        patterns.sort((a, b) => b.weight - a.weight);
        books[language] = { exact, patterns };
    }

    // The translation of a whole text, or null.
    function find(text, book) {
        const known = book.exact.get(text.toLowerCase());
        if (known) return /^[a-z]/.test(text) && /^[A-Z]/.test(known[0]) ? known[1].toLocaleLowerCase(current) : known[1];
        for (const { test, places, text: words } of book.patterns) {
            const match = test.exec(text);
            if (match) return words.replace(/\{([a-dnmq])\}/g, (_, place) => {
                const part = match[places.indexOf(place) + 1];
                return 'nmq'.includes(place) ? part : find(part, book) ?? part;
            });
        }
        const sentences = text.split(/(?<=[.!?]) (?=\S)/);
        if (sentences.length > 1) {
            const out = [];
            let known = false;
            for (let i = 0; i < sentences.length;) {
                // As many of them at once as have a key together.
                let size = sentences.length - i, found;
                while (size > 1 && !(found = book.exact.get(sentences.slice(i, i + size).join(' ').toLowerCase())?.[1])) size--;
                found ||= find(sentences[i], book);
                known ||= !!found;
                out.push(found || note(sentences[i]));
                i += size;
            }
            return known ? out.join(' ') : null;
        }
        for (const [mark, joint] of [[' · ', ' · '], [/, | and /, ', ']]) {
            const parts = text.split(mark);
            if (parts.length < 2) continue;
            const found = parts.map(part => find(part, book));
            if (found.every(Boolean) || (joint === ' · ' && found.some(Boolean))) return found.map((part, i) => part ?? parts[i]).join(joint);
        }
        const end = /^(.+)([.!?:])$/.exec(text), body = end && find(end[1], book);
        return body ? body + end[2] : null;
    }
    const note = text => { if (missing.size < 500 && /[A-Za-z]{2}/.test(text)) missing.add(text); return text; };

    function translate(value) {
        const text = String(value);
        if (current === 'en' || !/[A-Za-z]/.test(text)) return text;
        let result = shown.get(text);
        if (result === undefined) {
            const [, before, words, after] = /^(\s*)([\s\S]*?)(\s*)$/.exec(text);
            result = before + (find(words.replace(/\s+/g, ' '), books[current]) ?? note(words)) + after;
            if (shown.size > 3000) shown.clear();
            shown.set(text, result);
        }
        return result;
    }

    // ---- The page ----
    const ATTRIBUTES = ['title', 'aria-label', 'placeholder'];
    const sources = new WeakMap();          // text node or element: what was written there, and what it shows
    const silent = node => node?.closest?.('script, style, kbd, [translate="no"]');

    function put(holder, name, read, write) {
        const own = sources.get(holder) || {}, now = read(), last = own[name];
        if (!now || (last && now === last.shows && last.language === current)) return;
        const source = last && now === last.shows ? last.source : now, text = translate(source);
        if (text !== source || last) { own[name] = { source, shows: text, language: current }; sources.set(holder, own); }
        if (text !== now) write(text);
    }
    function dress(node) {
        if (node.nodeType === 3) { if (!silent(node.parentElement)) put(node, 'text', () => node.data, text => { node.data = text; }); return; }
        if (node.nodeType !== 1 || silent(node)) return;
        for (const name of ATTRIBUTES) if (node.hasAttribute(name)) put(node, name, () => node.getAttribute(name), text => node.setAttribute(name, text));
        for (const child of node.childNodes) dress(child);
    }
    // What the game wrote into an element with a single text, whatever it shows: to tell if it is out of date.
    function textOf(element) {
        const node = element.firstChild, own = node && sources.get(node)?.text;
        return own && node === element.lastChild && node.data === own.shows ? own.source : element.textContent;
    }

    let watcher = null;
    function watch() {
        watcher ||= new MutationObserver(changes => {
            for (const { type, target, addedNodes } of changes) {
                if (type === 'childList') addedNodes.forEach(dress);
                else if (type === 'characterData') dress(target);
                else if (!silent(target)) for (const name of ATTRIBUTES) if (target.hasAttribute(name)) put(target, name, () => target.getAttribute(name), text => target.setAttribute(name, text));
            }
        });
        watcher.disconnect();
        if (current !== 'en') watcher.observe(document.documentElement, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ATTRIBUTES });
    }
    function choose(language, save = true) {
        if (!Object.hasOwn(NAMES, language)) return;
        if (save) try { localStorage.setItem(KEY, language); } catch { /* Storage is optional. */ }
        if (language !== current) {
            current = language;
            shown.clear();
            document.documentElement.lang = language;
            dress(document.documentElement);
            watch();
        }
        for (const control of document.querySelectorAll('[data-language]')) control.setAttribute('aria-pressed', String(control.dataset.language === current));
        const list = document.getElementById('setting-language');
        if (list) list.value = current;
    }

    // The saved choice, or else the language of the browser.
    function start() {
        let saved = null;
        try { saved = localStorage.getItem(KEY); } catch { /* optional */ }
        choose(Object.hasOwn(NAMES, saved) ? saved : /^tr\b/i.test(navigator.language) ? 'tr' : 'en', false);
    }
    function setup() {
        const list = document.getElementById('setting-language');
        for (const [id, name] of Object.entries(NAMES)) list.add(new Option(name, id));
        list.addEventListener('change', () => choose(list.value));
        for (const button of document.querySelectorAll('[data-language]')) button.addEventListener('click', () => choose(button.dataset.language));
        choose(current, false);
    }

    return { add, start, setup, choose, translate, textOf, missing, get current() { return current; } };
})();
