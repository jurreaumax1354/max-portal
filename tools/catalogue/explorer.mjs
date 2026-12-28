const $ = (id) => document.getElementById(id);
const element = (tag, value, className) => {
  const node = document.createElement(tag);
  if (value) node.textContent = value;
  if (className) node.className = className;
  return node;
};
const state = { module: 'mii', selected: null, limit: 20 };

async function start() {
  const response = await fetch('/catalogue.json');
  if (!response.ok) throw new Error('Catalogue data unavailable.');
  const catalogue = await response.json();
  const artifacts = catalogue.artifacts.map((entry) => ({
    ...entry, title: entry.path, module: 'artifact', summary: 'Git inventory item at the locked baseline.',
    details: { category: entry.category, object: entry.object, ownership: entry.owner, rights: entry.rights, identicalPaths: String(entry.identicalPaths) },
  }));
  const records = [...catalogue.records, ...artifacts];
  const byId = new Map(records.map((record) => [record.id, record]));
  const index = new Map(records.map((record) => [record.id, [record.id, record.title, record.summary, ...Object.values(record.details)].join(' ').toLowerCase()]));
  const labels = { ...catalogue.modules, artifact: 'Source inventory' };
  const counts = { ...catalogue.counts, artifact: artifacts.length };
  for (const [number, label] of [
    [catalogue.counts.architecture, 'Architecture families'],
    [catalogue.counts.demand, 'Demand sectors'],
    [catalogue.counts.distribution, 'Distribution routes'],
    [artifacts.length, 'Tracked source paths'],
  ]) {
    const stat = element('div', null, 'metric');
    stat.append(element('strong', number.toLocaleString()), element('span', label));
    $('metrics').append(stat);
  }

  const nav = new Map();
  for (const [key, name] of Object.entries(labels)) {
    const button = element('button');
    button.append(element('span', name), element('span', counts[key].toLocaleString(), 'count'));
    button.onclick = () => switchModule(key);
    nav.set(key, button);
    $('modules').append(button);
  }

  function switchModule(key, selected = null) {
    state.module = key;
    state.selected = selected;
    state.limit = 20;
    $('query').value = '';
    $('module-name').textContent = labels[key];
    for (const [name, button] of nav) {
      if (name === key) button.setAttribute('aria-current', 'true');
      else button.removeAttribute('aria-current');
    }
    const statuses = [...new Set(records.filter((record) => record.module === key).map((record) => record.status))].sort();
    $('status').replaceChildren(new Option('All statuses', ''), ...statuses.map((status) => new Option(status, status)));
    render();
  }

  function relations(title, ids, detail) {
    if (!ids?.length) return;
    detail.append(element('h4', title));
    const list = element('ul', null, 'relations');
    for (const id of ids) {
      const target = byId.get(id);
      if (!target) continue;
      const row = element('li');
      const button = element('button', target.title);
      button.onclick = () => {
        switchModule(target.module, id);
        detail.querySelector('h3')?.focus();
      };
      row.append(button, element('span', labels[target.module]));
      list.append(row);
    }
    detail.append(list);
  }

  function renderDetail(record) {
    const detail = $('detail');
    detail.replaceChildren();
    if (!record) {
      detail.append(element('p', 'Select a record to inspect qualification, relationships and sources.'));
      return;
    }
    const heading = element('h3', record.title);
    heading.tabIndex = -1;
    detail.append(element('p', record.id, 'eyebrow record-id'), heading, element('p', record.summary));
    const list = element('dl');
    for (const [key, value] of Object.entries(record.details)) {
      list.append(element('dt', key.replace(/[A-Z]/g, (letter) => ' ' + letter.toLowerCase())), element('dd', value));
    }
    detail.append(list);
    const repository = record.details.sourceRepository;
    if (record.module === 'product' && /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+$/.test(repository)) {
      const link = element('a', 'Open product repository ↗');
      link.href = repository;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      detail.append(link);
    }
    if (record.module === 'evidence') {
      const { sourceType, source } = record.details;
      if (sourceType === 'primary-web' && source.startsWith('https://')) {
        const link = element('a', 'Open primary source ↗');
        link.href = source;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        detail.append(link);
      }
    }
    relations('Evidence', record.evidence, detail);
    relations('Linked records', record.links, detail);
    const inbound = records.filter((other) => other.module !== 'artifact' && (other.links?.includes(record.id) || other.evidence?.includes(record.id))).map((other) => other.id);
    relations('Referenced by', inbound, detail);
  }

  function render() {
    const query = $('query').value.trim().toLowerCase();
    const status = $('status').value;
    const matches = records.filter((record) => record.module === state.module && (!status || record.status === status) && index.get(record.id).includes(query));
    const selected = matches.find((record) => record.id === state.selected);
    const visible = matches.slice(0, state.limit);
    if (selected && !visible.includes(selected)) visible.unshift(selected);
    $('match-count').textContent = `${matches.length.toLocaleString()} matching records`;
    $('results').replaceChildren();
    for (const record of visible) {
      const row = element('li');
      const button = element('button');
      button.setAttribute('aria-pressed', String(record === selected));
      button.append(element('strong', record.title), element('small', [record.details.priority, record.details.disposition, record.status].filter(Boolean).join(' · ')));
      button.onclick = () => {
        state.selected = record.id;
        for (const control of $('results').querySelectorAll('button')) control.setAttribute('aria-pressed', String(control === button));
        renderDetail(record);
        if (matchMedia('(max-width: 640px)').matches) $('detail').querySelector('h3')?.focus();
      };
      row.append(button);
      $('results').append(row);
    }
    if (!matches.length) $('results').append(element('li', 'No matching records.', 'empty'));
    $('more').hidden = matches.length <= state.limit;
    renderDetail(selected);
  }

  $('query').oninput = $('status').onchange = () => {
    state.limit = 20;
    render();
  };
  $('more').onclick = () => { state.limit += 20; render(); };
  switchModule('mii', 'mii:commerce');
}

start().catch(() => { $('module-name').textContent = 'Catalogue unavailable. Reload to try again.'; });
