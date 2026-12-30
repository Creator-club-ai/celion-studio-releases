'use strict';
// Lists the notes of every release on GitHub. The text comes from outside, so it is only ever put in as text.
const root = new URL('.', document.currentScript.src);
const list = document.querySelector('#versions');
const make = (tag, text) => Object.assign(document.createElement(tag), { textContent: text });

/** Release notes use only headings, lists and paragraphs of Markdown. */
function notes(text) {
  const parts = [];
  for (const line of text.split(/\r?\n/).map((l) => l.replace(/\*\*|`/g, '').trim()).filter(Boolean)) {
    const item = line.match(/^[-*] +(.*)/);
    if (!item) parts.push(line.startsWith('#') ? make('h3', line.replace(/^#+ */, '')) : make('p', line));
    else {
      if (parts.at(-1)?.tagName !== 'UL') parts.push(make('ul'));
      parts.at(-1).append(make('li', item[1]));
    }
  }
  return parts;
}

async function show() {
  const { repo, live } = await (await fetch(new URL('releases.json', root))).json();
  if (!live) return;
  const reply = await fetch(`https://api.github.com/repos/${repo}/releases?per_page=30`);
  if (!reply.ok) throw new Error(reply.status);
  const releases = (await reply.json()).filter((release) => !release.draft && !release.prerelease);
  if (!releases.length) return;
  const day = new Intl.DateTimeFormat(document.documentElement.lang, { dateStyle: 'long' });
  list.replaceChildren(...releases.map((release) => {
    const box = document.createElement('article');
    const date = make('time', day.format(new Date(release.published_at)));
    date.dateTime = release.published_at;
    box.append(make('h2', release.tag_name.replace(/^v/, '')), date, ...notes(release.body ?? ''));
    return box;
  }));
}
show().catch(() => list.replaceChildren(make('p', list.dataset.fail)));
