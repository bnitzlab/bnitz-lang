const {textElement} = BNITZView;
const readings = document.querySelector('#readings');
const papers = document.querySelector('#papers');
const otherExamples = document.querySelector('#other-examples');
const otherPapers = document.querySelector('#other-papers');
const reading = document.querySelector('#reading');
const title = document.querySelector('#title');
const metadata = document.querySelector('#metadata');
const abstract = document.querySelector('#abstract');
const map = document.querySelector('#map');
const planetDefinition = document.querySelector('#planet-definition');
const status = document.querySelector('#status');
const playground = textElement('a', 'playground');
const playgroundLink = document.querySelector('#playground-link');
const exportDocument = document.querySelector('#export-document');
const arxivImport = document.querySelector('#arxiv-import');
const arxivUrl = document.querySelector('#arxiv-url');
const arxivStatus = arxivImport.querySelector('[role="status"]');
const documentStatus = document.querySelector('#document-status');
const editor = document.querySelector('#planet-editor');
const addPlanet = document.querySelector('#add-planet');
const planetMenu = document.querySelector('#planet-menu');
const removePlanet = document.querySelector('#remove-planet');
const undoPlanet = document.querySelector('#undo-planet');
const newCore = document.querySelector('#new-core');
const aboutRoute = '#about';
const aboutPage = document.documentElement.classList.contains('article-home');
const mapRoute = '#playground/map';
const featuredExamples = new Set([
  'a_method_for_obtaining_digital_signatures_and_public_key_cryptosystems.bnitz',
  'attention_is_all_you_need.bnitz',
  'bitcoin_a_peer_to_peer_electronic_cash_system.bnitz',
  'collective_dynamics_of_small_world_networks.bnitz',
  'finding_structure_in_time.bnitz',
  'ironies_of_automation.bnitz',
  'on_the_psychophysical_law.bnitz',
  'semantic_primitives_fifty_years_later.bnitz',
  'three_models_for_the_description_of_language.bnitz',
]);
const pages = new Map([[playgroundLink.hash, {row: playgroundLink}]]);
const links = new Map();
const segments = [];
let active;
let article;
let selectedId;
let hovered;
let workspace;
let importRequest;

let showLegendRelation;

async function loadLegend() {
  const legend = document.querySelector('#legend');
  try {
    const response = await fetch('/RULES.md', {cache: 'no-cache'});
    if (!response.ok) throw new Error('Could not load RULES.md.');
    const definitions = BNITZModel.parseLegendDefinitions(await response.text());
    if (aboutPage) {
      showLegendRelation = (role, target = planetDefinition) => {
        const definition = definitions[role];
        target.textContent = definition ? `${BNITZModel.label({relation: role})} — ${definition}` : '';
      };
    } else {
      showLegendRelation = BNITZView.legend(legend, definitions);
    }
  } catch (error) {
    legend.classList.add('status');
    legend.textContent = error.message;
  }
}

function sourceLink(source) {
  if (typeof source !== 'string') return null;
  try {
    const url = new URL(source);
    if (!['http:', 'https:'].includes(url.protocol)) return null;
    const link = textElement('a', 'source');
    link.href = url.href;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    return link;
  } catch {
    return null;
  }
}

function renderMetadata(target, paper, action) {
  const details = [paper.author, paper.year && textElement('time', paper.year), sourceLink(paper.source), action].filter(Boolean);
  target.replaceChildren(...details.flatMap((part, index) => index ? [' · ', part] : [part]));
}

function renderHeading() {
  const editing = active === workspace;
  title.textContent = article.title;
  document.title = `BNITZ - ${editing ? 'Playground' : article.title}`;
  abstract.setAttribute('aria-label', article.title ? `${article.title} article text` : 'Article text');
  renderMetadata(metadata, article, !editing && !aboutPage && playground);
}

function openWorkspace(document) {
  workspace = {article: document, undo: []};
  pages.set(mapRoute, workspace);
  location.hash = mapRoute;
}

function paintText(container, paper, marks, onSegment) {
  const ranges = paper.spans.flatMap(planet =>
    BNITZModel.highlights(planet).map(range => ({...range, planetId: planet.id})));
  const fragment = document.createDocumentFragment();
  let offset = 0;
  marks.clear();
  for (const part of paper.text.split(/(\r?\n[ \t]*(?:\r?\n)+)/)) {
    const end = offset + part.length;
    if (part.trim()) {
      const paragraph = document.createElement('p');
      const local = ranges.filter(range => range.start < end && range.end > offset).map(range => ({
        ...range,
        start: Math.max(0, range.start - offset),
        end: Math.min(part.length, range.end - offset),
      }));
      BNITZView.paintText(paragraph, part, local, (mark, matches) => marks.set(mark, matches), {
        typeset: true,
        onSegment: onSegment && ((node, start, end) => onSegment(node, offset + start, offset + end)),
      });
      fragment.append(paragraph);
    }
    offset = end;
  }
  container.replaceChildren(fragment);
}

function paintArticle() {
  const scrollTop = abstract.scrollTop;
  segments.length = 0;
  hovered = null;
  paintText(abstract, article, links, (node, start, end) => segments.push({node, start, end}));
  abstract.scrollTop = scrollTop;
  highlight();
  updateEditor();
}

function highlightTextAndMap(container, marks, hoveredMark, selection) {
  const ids = new Set(hoveredMark ? marks.get(hoveredMark).map(range => range.planetId) : selection ? [selection] : []);
  BNITZView.select(container, ...ids);
  for (const [mark, ranges] of marks) {
    mark.classList.toggle('highlighted', ranges.some(range => ids.has(range.planetId)));
  }
}

function highlight() {
  highlightTextAndMap(map, links, hovered, selectedId);
}

function hoverText(mark) {
  if (hovered === mark) return;
  hovered = mark;
  highlight();
}

function selectPlanet(planet) {
  hovered = null;
  selectedId = planet && planet.id !== selectedId ? planet.id : null;
  showLegendRelation?.(selectedId ? planet.relation ?? 'core' : null);
  highlight();
  updateEditor();
}

function selectedPlanet() {
  return article.spans.find(planet => planet.id === selectedId);
}

function paintMap(container, paper, onSelect, filterId) {
  BNITZView.map(container, paper, onSelect, filterId);
  for (const planet of paper.spans) {
    if (planet.highlights?.length === 0) {
      container.querySelector(`[data-id="${CSS.escape(planet.id)}"]`).setAttribute('aria-label', BNITZModel.label(planet));
    }
  }
}

function redrawMap() {
  planetMenu.hidePopover();
  if (article.core) {
    paintMap(map, article, selectPlanet);
  } else {
    newCore.hidden = !article.text.trim();
    map.replaceChildren(newCore);
  }
  paintArticle();
}

function updateEditor() {
  exportDocument.disabled = !article.core;
  addPlanet.disabled = !selectedId;
  const hasChildren = selectedId != null && article.spans.some(span => span.parent === selectedId);
  removePlanet.disabled = !selectedId || hasChildren;
  removePlanet.ariaDescription = hasChildren ? 'Delete the child planets first.' : null;
  undoPlanet.disabled = !workspace?.undo.length;
}

function focusPlanet() {
  map.querySelector('[aria-pressed="true"], #new-core')?.focus({preventScroll: true});
}

function editMap(spans, core, selection) {
  workspace.undo.push({spans: article.spans, core: article.core, selection: selectedId});
  article.spans = spans;
  article.core = core;
  selectedId = selection;
  redrawMap();
  const planet = selectedPlanet();
  showLegendRelation?.(planet?.relation ?? 'core');
}

function addChild(relation) {
  const parent = selectedPlanet();
  let n = article.spans.length + 1;
  while (article.spans.some(planet => planet.id === `s${n}`)) n++;
  const planet = {id: `s${n}`, start: parent?.start ?? 0, end: parent?.end ?? article.text.length, highlights: []};
  if (parent) Object.assign(planet, {parent: parent.id, relation});
  editMap([...article.spans, planet], article.core ?? planet.id, planet.id);
  focusPlanet();
}

function toggleTextHighlight() {
  if (active !== workspace || !selectedId || planetMenu.matches(':popover-open')) return;
  const selection = window.getSelection();
  if (!selection.rangeCount || selection.isCollapsed) return;
  const range = selection.getRangeAt(0);
  if (!abstract.contains(selection.anchorNode)) return;
  let first;
  let last;
  // Typeset math and smart quotes are atomic. Plain text keeps its source offsets.
  for (const {node, start, end} of segments) {
    if (!range.intersectsNode(node)) continue;
    const plain = node.nodeType === Node.TEXT_NODE && node.length === end - start;
    const from = plain && range.startContainer === node ? start + range.startOffset : start;
    const to = plain && range.endContainer === node ? start + range.endOffset : end;
    if (from >= to) continue;
    first ??= from;
    last = to;
  }
  const planet = selectedPlanet();
  const edited = BNITZPlayground.toggleHighlight(article.text, planet, {start: first, end: last});
  if (edited === planet) return;
  selection.removeAllRanges();
  editMap(article.spans.map(span => span === planet ? edited : span), article.core, selectedId);
}

playground.href = mapRoute;
playground.addEventListener('click', event => {
  event.preventDefault();
  openWorkspace(structuredClone(article));
});

function cancelImport() {
  importRequest?.abort();
  arxivStatus.classList.remove('loading');
  arxivStatus.textContent = '';
}

arxivUrl.addEventListener('input', event => {
  cancelImport();
  if (event.inputType === 'insertFromPaste') arxivImport.requestSubmit();
});
arxivImport.addEventListener('submit', async event => {
  event.preventDefault();
  cancelImport();
  const url = arxivUrl.value.trim();
  if (!/^(?:https?:\/\/)?(?:www\.)?arxiv\.org\/abs\/\S+$/i.test(url)) {
    arxivStatus.textContent = 'Enter an arXiv abstract link like https://arxiv.org/abs/1706.03762';
    return;
  }
  const request = new AbortController();
  importRequest = request;
  arxivStatus.classList.add('loading');
  arxivStatus.textContent = 'Loading…';
  const minimumLoadingTime = new Promise(resolve => setTimeout(resolve, 2000));
  try {
    const query = new URLSearchParams({url});
    const response = await fetch(`/arxiv?${query}`, {signal: request.signal});
    const paper = await response.json();
    if (!response.ok) throw new Error(paper.error || 'Could not load the paper.');
    await minimumLoadingTime;
    if (request.signal.aborted || location.hash !== playgroundLink.hash) return;
    document.querySelector('.reader-legend').open = false;
    const nucleus = {id: 's1', start: 0, end: paper.text.length, highlights: []};
    openWorkspace({...paper, version: 3, core: nucleus.id, spans: [nucleus]});
  } catch (error) {
    await minimumLoadingTime;
    if (!request.signal.aborted) {
      arxivStatus.classList.remove('loading');
      arxivStatus.textContent = error.message;
    }
  }
});

exportDocument.addEventListener('click', () => {
  try {
    BNITZView.download(BNITZModel.validate(article), BNITZPlayground.filename(article.title));
    documentStatus.textContent = '';
  } catch (error) {
    documentStatus.textContent = `Could not export: ${error.message}`;
  }
});

newCore.addEventListener('click', () => addChild());
for (const [key, [name, , icon]] of Object.entries(BNITZModel.relations)) {
  const option = textElement('button', name);
  option.type = 'button';
  option.setAttribute('role', 'menuitem');
  option.tabIndex = -1;
  const symbol = new Image(18, 18);
  symbol.src = `/assets/${icon}.svg?v=0.0.6`;
  symbol.alt = '';
  option.prepend(symbol);
  option.addEventListener('click', () => addChild(key));
  planetMenu.append(option);
}

addPlanet.addEventListener('click', event => {
  planetMenu.firstElementChild.autofocus = event.detail === 0;
});
addPlanet.addEventListener('keydown', event => {
  if (event.key === 'ArrowDown') {
    event.preventDefault();
    addPlanet.click();
  }
});
planetMenu.addEventListener('keydown', event => {
  const item = event.target;
  const first = planetMenu.firstElementChild;
  const last = planetMenu.lastElementChild;
  const next = {
    ArrowDown: item.nextElementSibling ?? first,
    ArrowUp: item.previousElementSibling ?? last,
    Home: first,
    End: last,
  }[event.key];
  if (next) {
    event.preventDefault();
    next.focus();
  } else if (event.key === 'Tab') planetMenu.hidePopover();
});

removePlanet.addEventListener('click', () => {
  const planet = selectedPlanet();
  const remaining = article.spans.filter(span => span !== planet);
  editMap(remaining, planet.id === article.core ? null : article.core, null);
  undoPlanet.focus({preventScroll: true});
});

undoPlanet.addEventListener('click', () => {
  const {spans, core, selection} = workspace.undo.pop();
  article.spans = spans;
  article.core = core;
  selectedId = selection;
  redrawMap();
  showLegendRelation?.(selectedPlanet()?.relation ?? 'core');
  focusPlanet();
});

abstract.addEventListener('pointerdown', event => {
  // Keep the release when a highlight drag ends beyond the last line.
  if (active === workspace && selectedId && event.button === 0 && event.pointerType !== 'touch') {
    abstract.setPointerCapture(event.pointerId);
  }
});
abstract.addEventListener('pointerup', event => {
  if (event.button === 0 && event.pointerType !== 'touch') toggleTextHighlight();
});
abstract.addEventListener('touchend', () => requestAnimationFrame(toggleTextHighlight), {passive: true});
abstract.addEventListener('keyup', event => {
  if (event.key === 'Shift') toggleTextHighlight();
});

function readingRoute(name) {
  return `#readings/${encodeURIComponent(name)}`;
}

function createExampleReader() {
  const section = document.querySelector('#selected-example');
  const heading = document.querySelector('#example-title');
  const metadata = document.querySelector('#example-metadata');
  const abstract = document.querySelector('#example-abstract');
  const map = document.querySelector('#example-map');
  const definition = document.querySelector('#example-planet-definition');
  const marks = new Map();
  let current;
  let selected;
  let hovered;

  function hover(mark) {
    if (hovered === mark) return;
    hovered = mark;
    highlightTextAndMap(map, marks, hovered, selected);
  }

  function select(planet) {
    selected = planet && planet.id !== selected ? planet.id : null;
    hovered = null;
    showLegendRelation?.(selected ? planet.relation ?? 'core' : null, definition);
    highlightTextAndMap(map, marks, hovered, selected);
  }

  abstract.addEventListener('pointerover', event => {
    if (event.pointerType !== 'touch') hover(event.target.closest('mark'));
  });
  abstract.addEventListener('pointerleave', () => hover(null));
  map.addEventListener('pointerdown', event => {
    if (event.target.closest('.planet')) event.preventDefault();
  });
  section.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      select(null);
    }
  });

  return (focus = false) => {
    const name = new URLSearchParams(location.search).get('paper');
    const entry = name ? pages.get(readingRoute(name)) : undefined;
    if (entry !== current) {
      current?.row?.removeAttribute('aria-current');
      current = entry;
      section.hidden = !entry;
      if (entry) {
        const paper = entry.article;
        entry.row?.setAttribute('aria-current', 'true');
        otherExamples.open = true;
        heading.textContent = paper.title;
        renderMetadata(metadata, paper);
        abstract.setAttribute('aria-label', `${paper.title} article text`);
        paintText(abstract, paper, marks);
        abstract.scrollTop = 0;
        paintMap(map, paper, select, 'example-planet-lime');
        selected = hovered = null;
        definition.textContent = '';
      }
    }
    if (entry && focus) {
      heading.focus({preventScroll: true});
      section.scrollIntoView({block: 'nearest'});
    }
  };
}

const showExample = aboutPage ? createExampleReader() : null;
otherPapers.addEventListener('click', event => {
  const row = event.target.closest('a');
  if (!row || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  if (location.href !== row.href) history.pushState(null, '', row.href);
  showExample(true);
});

function show() {
  // Keep old paper and Playground links working, including fragment changes on the homepage.
  if (aboutPage && /^#(?:readings\/|playground(?:\/|$))/.test(location.hash)) {
    location.replace('/examples' + location.search + location.hash);
    return;
  }
  if (!aboutPage && location.hash === aboutRoute) {
    location.replace('/about' + location.search);
    return;
  }
  const previous = active;
  if (location.hash === mapRoute && !workspace) history.replaceState(null, '', playgroundLink.hash);
  const route = aboutPage ? aboutRoute : location.hash;
  active = pages.get(route);
  if (active === previous) return;
  const importing = route === playgroundLink.hash;
  cancelImport();
  arxivImport.reset();
  arxivImport.hidden = !importing;
  article = active?.article;
  reading.hidden = !article;
  readings.hidden = Boolean(active);
  planetMenu.hidePopover();
  const editing = Boolean(active && active === workspace);
  selectedId = editing ? article.core : null;
  hovered = null;
  editor.hidden = !editing;
  documentStatus.textContent = '';
  if (importing || editing) playgroundLink.setAttribute('aria-current', 'page');
  else playgroundLink.removeAttribute('aria-current');
  document.title = 'BNITZ - Examples';
  if (importing) {
    document.title = 'BNITZ - Playground';
    arxivUrl.focus({preventScroll: true});
  } else if (article) {
    renderHeading();
    redrawMap();
    if (editing || aboutPage) showLegendRelation?.(editing ? 'core' : null);
    abstract.scrollTop = 0;
    title.focus({preventScroll: true});
  } else {
    previous?.row?.focus({preventScroll: true});
  }
  window.scrollTo(0, 0);
}

async function loadExamples() {
  const response = await fetch('/library.json');
  if (!response.ok) throw new Error('Could not load the reading list.');
  const {fromFolder, files, customLibrary = false} = await response.json();
  const entries = [];
  const errors = [];
  for (const {name, text} of files) {
    try {
      const article = BNITZModel.validate(JSON.parse(text));
      const author = typeof article.author === 'string' ? article.author.trim() : '';
      const year = Number.isInteger(article.year) && article.year > 0 && article.year < 10000 ? article.year : null;
      entries.push({name, article, author, year});
    } catch (error) {
      errors.push(`${name}: ${error.message}`);
    }
  }
  entries.sort((a, b) => (a.year ?? 10000) - (b.year ?? 10000) || a.name.localeCompare(b.name));
  return {fromFolder, entries, errors, customLibrary};
}

function readingLink(entry, href) {
  const row = document.createElement('a');
  row.className = 'reading';
  row.href = href;
  row.append(textElement('span', entry.article.title), textElement('span', entry.author), textElement('time', entry.year ?? ''));
  return row;
}

async function loadHome() {
  const examples = loadExamples().catch(() => ({entries: []}));
  const [response] = await Promise.all([fetch('/about.bnitz'), loadLegend()]);
  if (!response.ok) throw new Error('Could not load the About article.');
  const article = BNITZModel.validate(await response.json());
  pages.set(aboutRoute, {article});
  show();

  const {entries, customLibrary} = await examples;
  for (const entry of entries) pages.set(readingRoute(entry.name), entry);
  const featured = entries.filter(entry => customLibrary || featuredExamples.has(entry.name));
  if (featured.length) {
    const url = new URL(location.href);
    url.hash = '';
    for (const entry of featured) {
      url.searchParams.set('paper', entry.name);
      entry.row = readingLink(entry, url.href);
      otherPapers.append(entry.row);
    }
    otherExamples.hidden = false;
  }
  showExample();
}

async function load() {
  if (aboutPage) return loadHome();
  const [{fromFolder, entries, errors, customLibrary}] = await Promise.all([loadExamples(), loadLegend()]);
  for (const entry of entries) {
    const route = readingRoute(entry.name);
    pages.set(route, entry);
    if (customLibrary || featuredExamples.has(entry.name)) {
      entry.row = readingLink(entry, route);
      papers.append(entry.row);
    }
  }
  status.textContent = errors.join(' · ');
  status.hidden = !errors.length;
  if (!fromFolder && entries.length && !location.href.includes('#')) {
    history.replaceState(null, '', readingRoute(entries[0].name));
  }
  show();
}

abstract.addEventListener('pointerover', event => {
  if (event.pointerType !== 'touch' && !(active === workspace && selectedId)) hoverText(event.target.closest('mark'));
});
abstract.addEventListener('pointerleave', () => hoverText(null));
// Keep pointer selection from scrolling a focusable map or legend item into view.
for (const container of [map, document.querySelector('#legend')]) {
  container.addEventListener('pointerdown', event => {
    if (event.target.closest('.planet, button')) event.preventDefault();
  });
}
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !document.querySelector(':popover-open') && (selectedId || hovered)) selectPlanet(null);
});
window.addEventListener('hashchange', show);
if (aboutPage) window.addEventListener('popstate', () => showExample());
show();
load().catch(error => {
  status.textContent = error.message;
  status.hidden = false;
});
