const PUBCHEM_API = 'https://pubchem.ncbi.nlm.nih.gov/rest/pug';
const BACKEND_API = window.BACKEND_API || '';

let currentSmiles = '';
let localDescriptorData = null;
let jsmeApplet = null;
let jsmeLoaded = false;
let pubchemEnabled = false;

document.getElementById('query').addEventListener('keydown', e => {
  if (e.key === 'Enter') search();
});

function fillAndSearch(q) {
  document.getElementById('query').value = q;
  search();
}

function copyText(id) {
  const text = document.getElementById(id).textContent;
  navigator.clipboard.writeText(text);
}

function showError(msg) {
  const el = document.getElementById('error');
  el.textContent = msg;
  el.style.display = 'block';
}

// Resolve SMILES via backend RDKit → canonical SMILES, InChI, InChIKey, formula, MW
async function resolveSmiles(smiles) {
  const res = await fetch(
    `${BACKEND_API}/api/compound/resolve?smiles=${encodeURIComponent(smiles)}`
  );
  if (!res.ok) return null;
  return await res.json();
}

// Try to find CID by InChIKey via PubChem
async function findCidByInChIKey(inchikey) {
  try {
    const res = await fetch(
      `${PUBCHEM_API}/compound/inchikey/${encodeURIComponent(inchikey)}/cids/JSON`
    );
    if (!res.ok) return null;
    const data = await res.json();
    const cid = data.IdentifierList.CID[0];
    return (cid && cid !== 0) ? cid : null;
  } catch (_) {
    return null;
  }
}

// Display results with full PubChem data
async function displayWithPubChem(cid, resolved) {
  // Get properties
  const props = 'CanonicalSMILES,IsomericSMILES,MolecularFormula,MolecularWeight,IUPACName';
  const propRes = await fetch(
    `${PUBCHEM_API}/compound/cid/${cid}/property/${props}/JSON`
  );
  if (!propRes.ok) throw new Error('化合物情報の取得に失敗しました');
  const propData = await propRes.json();
  const p = propData.PropertyTable.Properties[0];

  // Get synonyms
  let name = '';
  try {
    const synRes = await fetch(
      `${PUBCHEM_API}/compound/cid/${cid}/synonyms/JSON`
    );
    if (synRes.ok) {
      const synData = await synRes.json();
      const syns = synData.InformationList.Information[0].Synonym || [];
      if (syns.length > 0) name = syns[0];
    }
  } catch (_) {}

  const smiles = p.CanonicalSMILES || p.SMILES || '';
  const isoSmiles = p.IsomericSMILES || p.ConnectivitySMILES || '';

  // Get SVG
  let structureSvg = '';
  if (smiles) {
    try {
      const svgRes = await fetch(
        `${BACKEND_API}/api/compound/svg?smiles=${encodeURIComponent(smiles)}`
      );
      if (svgRes.ok) {
        const svgData = await svgRes.json();
        structureSvg = svgData.structure_svg || '';
      }
    } catch (e) {
      console.error('SVG fetch failed:', e);
    }
  }

  // Resolve for InChIKey if not already provided
  if (!resolved && smiles) {
    resolved = await resolveSmiles(smiles);
  }

  // Populate UI
  document.getElementById('compoundName').textContent = name || smiles;
  document.getElementById('cidInfo').innerHTML =
    `PubChem CID: <a href="https://pubchem.ncbi.nlm.nih.gov/compound/${cid}" target="_blank" rel="noopener">${cid}</a>`;
  document.getElementById('smiles').textContent = smiles;
  document.getElementById('isoSmiles').textContent = isoSmiles;
  document.getElementById('isoSmilesRow').style.display =
    (isoSmiles && isoSmiles !== smiles) ? '' : 'none';

  // InChIKey
  if (resolved && resolved.inchikey) {
    document.getElementById('inchikey').textContent = resolved.inchikey;
    document.getElementById('inchikeyRow').style.display = '';
  } else {
    document.getElementById('inchikeyRow').style.display = 'none';
  }

  document.getElementById('formula').textContent = p.MolecularFormula;
  document.getElementById('mw').textContent = p.MolecularWeight;
  document.getElementById('iupac').textContent = p.IUPACName || '-';

  // Structure
  const structureEl = document.getElementById('structureSvg');
  if (structureSvg) {
    structureEl.innerHTML = structureSvg;
  } else {
    structureEl.innerHTML =
      `<img src="${PUBCHEM_API}/compound/cid/${cid}/PNG?image_size=400x400" alt="2D Structure" style="max-width:100%;height:auto;">`;
  }

  document.getElementById('result').style.display = 'block';
  currentSmiles = smiles;
  localDescriptorData = null;
  resetLocalDescriptors();

  if (smiles) fetchDescriptors(smiles);
}

// Display results with only RDKit data (PubChem unregistered)
async function displaySmilesOnly(resolved) {
  const smiles = resolved.canonical_smiles;

  // Get SVG
  let structureSvg = '';
  try {
    const svgRes = await fetch(
      `${BACKEND_API}/api/compound/svg?smiles=${encodeURIComponent(smiles)}`
    );
    if (svgRes.ok) {
      const svgData = await svgRes.json();
      structureSvg = svgData.structure_svg || '';
    }
  } catch (e) {
    console.error('SVG fetch failed:', e);
  }

  // Populate UI with SMILES-only info
  document.getElementById('compoundName').textContent = smiles;
  document.getElementById('cidInfo').innerHTML = pubchemEnabled
    ? '<span class="pubchem-unavailable">PubChemに未登録</span>'
    : '<span class="pubchem-unavailable">PubChem検索無効</span>';
  document.getElementById('smiles').textContent = smiles;
  document.getElementById('isoSmiles').textContent = '';
  document.getElementById('isoSmilesRow').style.display = 'none';

  // InChIKey
  if (resolved.inchikey) {
    document.getElementById('inchikey').textContent = resolved.inchikey;
    document.getElementById('inchikeyRow').style.display = '';
  } else {
    document.getElementById('inchikeyRow').style.display = 'none';
  }

  document.getElementById('formula').textContent = resolved.molecular_formula || '-';
  document.getElementById('mw').textContent =
    resolved.molecular_weight != null ? resolved.molecular_weight : '-';
  document.getElementById('iupac').textContent = '-';

  // Structure
  const structureEl = document.getElementById('structureSvg');
  if (structureSvg) {
    structureEl.innerHTML = structureSvg;
  } else {
    structureEl.innerHTML = '<p style="color:#94a3b8;">構造を表示できません</p>';
  }

  document.getElementById('result').style.display = 'block';
  currentSmiles = smiles;
  localDescriptorData = null;
  resetLocalDescriptors();

  if (smiles) fetchDescriptors(smiles);
}

// SMILES search flow
async function searchBySmiles(smiles) {
  const errorEl = document.getElementById('error');
  const resultEl = document.getElementById('result');
  const spinnerEl = document.getElementById('spinner');
  const btn = document.getElementById('searchBtn');

  errorEl.style.display = 'none';
  resultEl.style.display = 'none';
  spinnerEl.style.display = 'block';
  btn.disabled = true;

  try {
    // Step 1: Resolve SMILES via backend
    const resolved = await resolveSmiles(smiles);
    if (!resolved) throw new Error('無効なSMILES文字列です');

    // Step 2: Try to find in PubChem by InChIKey (only if PubChem enabled)
    const cid = (pubchemEnabled && resolved.inchikey) ? await findCidByInChIKey(resolved.inchikey) : null;

    if (cid) {
      // Found in PubChem — display full info
      await displayWithPubChem(cid, resolved);
    } else {
      // Not in PubChem — display SMILES-only info
      await displaySmilesOnly(resolved);
    }
  } catch (err) {
    showError(err.message || '検索中にエラーが発生しました');
  } finally {
    spinnerEl.style.display = 'none';
    btn.disabled = false;
  }
}

async function search() {
  const query = document.getElementById('query').value.trim();
  if (!query) return;

  const errorEl = document.getElementById('error');
  const resultEl = document.getElementById('result');
  const spinnerEl = document.getElementById('spinner');
  const btn = document.getElementById('searchBtn');

  errorEl.style.display = 'none';
  resultEl.style.display = 'none';
  spinnerEl.style.display = 'block';
  btn.disabled = true;

  if (!pubchemEnabled) {
    // PubChem disabled: treat input as SMILES only
    try {
      const resolved = await resolveSmiles(query);
      if (!resolved) throw new Error('無効なSMILES文字列です');
      await displaySmilesOnly(resolved);
    } catch (err) {
      showError(err.message || '検索中にエラーが発生しました');
    } finally {
      spinnerEl.style.display = 'none';
      btn.disabled = false;
    }
    return;
  }

  try {
    // Step 1: Try name/CAS search via PubChem
    const cidRes = await fetch(
      `${PUBCHEM_API}/compound/name/${encodeURIComponent(query)}/cids/JSON`
    );

    if (cidRes.ok) {
      const cidData = await cidRes.json();
      const cid = cidData.IdentifierList.CID[0];
      if (cid && cid !== 0) {
        // Found by name — get InChIKey too
        await displayWithPubChem(cid, null);
        spinnerEl.style.display = 'none';
        btn.disabled = false;
        return;
      }
    }

    // Step 2: Name search failed — try as SMILES
    spinnerEl.style.display = 'none';
    btn.disabled = false;
    await searchBySmiles(query);
  } catch (err) {
    // PubChem name search threw — try SMILES fallback
    spinnerEl.style.display = 'none';
    btn.disabled = false;
    await searchBySmiles(query);
  }
}

// ==================== PubChem Access Control ====================

function enablePubChem() {
  pubchemEnabled = true;
  document.getElementById('pubchemDisabledState').style.display = 'none';
  document.getElementById('pubchemEnabledState').style.display = '';
}

function disablePubChem() {
  pubchemEnabled = false;
  document.getElementById('pubchemDisabledState').style.display = '';
  document.getElementById('pubchemEnabledState').style.display = 'none';
}

// ==================== JSME Editor ====================

function loadJSME() {
  return new Promise((resolve, reject) => {
    if (jsmeLoaded) { resolve(); return; }
    const script = document.createElement('script');
    script.src = 'https://jsme-editor.github.io/dist/jsme/jsme.nocache.js';
    script.onload = () => {
      jsmeLoaded = true;
      resolve();
    };
    script.onerror = () => reject(new Error('JSMEの読み込みに失敗しました'));
    document.head.appendChild(script);
  });
}

async function openEditor() {
  const modal = document.getElementById('jsmeModal');
  modal.style.display = 'flex';

  try {
    await loadJSME();
    // Wait a bit for JSME to initialize
    if (!jsmeApplet) {
      // jsme.nocache.js defines jsmeOnLoad globally
      window.jsmeOnLoad = function() {
        jsmeApplet = new JSApplet.JSME('jsmeContainer', '500px', '400px');
        // If we have current SMILES, load it
        if (currentSmiles) {
          jsmeApplet.readMolecule(currentSmiles);
        }
      };
      // If JSME is already loaded and jsmeOnLoad hasn't fired, trigger it
      if (typeof JSApplet !== 'undefined' && JSApplet.JSME) {
        window.jsmeOnLoad();
      }
    } else {
      if (currentSmiles) {
        jsmeApplet.readMolecule(currentSmiles);
      }
    }
  } catch (e) {
    console.error('JSME load error:', e);
    showError('構造エディタの読み込みに失敗しました');
    modal.style.display = 'none';
  }
}

function closeEditor(event) {
  if (event && event.target !== event.currentTarget) return;
  document.getElementById('jsmeModal').style.display = 'none';
}

function useEditorStructure() {
  if (!jsmeApplet) return;
  const smiles = jsmeApplet.smiles();
  if (!smiles) {
    showError('構造が描画されていません');
    return;
  }
  document.getElementById('jsmeModal').style.display = 'none';
  document.getElementById('query').value = smiles;
  searchBySmiles(smiles);
}

// ==================== Descriptors ====================

async function fetchDescriptors(smiles) {
  const section = document.getElementById('descriptorsSection');
  const spinner = document.getElementById('descriptorSpinner');
  const errorEl = document.getElementById('descriptorError');

  // Reset and show section with loading state
  section.style.display = '';
  spinner.style.display = 'inline-block';
  errorEl.style.display = 'none';
  document.getElementById('sasaArea').textContent = '-';
  document.getElementById('sasaVolume').textContent = '-';
  document.getElementById('pInt').textContent = '-';

  try {
    const res = await fetch(
      `${BACKEND_API}/api/compound/descriptors?smiles=${encodeURIComponent(smiles)}`
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || '記述子の計算に失敗しました');
    }
    const data = await res.json();
    const d = data.descriptors;

    document.getElementById('sasaArea').textContent = d.sasa_area;
    document.getElementById('sasaVolume').textContent = d.sasa_volume;
    document.getElementById('pInt').textContent = d.p_int;
  } catch (e) {
    console.error('Descriptor fetch failed:', e);
    errorEl.textContent = e.message || '記述子の取得に失敗しました';
    errorEl.style.display = 'block';
  } finally {
    spinner.style.display = 'none';
  }
}

function resetLocalDescriptors() {
  const section = document.getElementById('localDescriptorsSection');
  const content = document.getElementById('localDescriptorContent');
  const errorEl = document.getElementById('localDescriptorError');
  const btn = document.getElementById('computeLocalBtn');

  section.style.display = '';
  content.style.display = 'none';
  errorEl.style.display = 'none';
  btn.disabled = false;
  btn.style.display = '';
}

async function computeLocalDescriptors() {
  if (!currentSmiles) return;

  const spinner = document.getElementById('localDescriptorSpinner');
  const content = document.getElementById('localDescriptorContent');
  const errorEl = document.getElementById('localDescriptorError');
  const btn = document.getElementById('computeLocalBtn');

  btn.disabled = true;
  spinner.style.display = 'inline-block';
  errorEl.style.display = 'none';
  content.style.display = 'none';

  try {
    const res = await fetch(
      `${BACKEND_API}/api/compound/local-descriptors?smiles=${encodeURIComponent(currentSmiles)}`
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'ローカル記述子の計算に失敗しました');
    }
    localDescriptorData = await res.json();

    // Populate atom selector
    const selector = document.getElementById('atomSelector');
    selector.innerHTML = '';
    localDescriptorData.atoms.forEach(a => {
      const opt = document.createElement('option');
      opt.value = a.index;
      opt.textContent = `${a.index}: ${a.element}`;
      selector.appendChild(opt);
    });

    // Show/hide charge and xTB fields
    const hasCharges = localDescriptorData.charge_method != null;
    const xtb = localDescriptorData.xtb_available;
    document.getElementById('chargeItem').style.display = hasCharges ? '' : 'none';
    if (hasCharges) {
      document.getElementById('chargeLabel').textContent =
        'Charge (' + localDescriptorData.charge_method + ')';
    }
    document.getElementById('fukuiPlusItem').style.display = xtb ? '' : 'none';
    document.getElementById('fukuiMinusItem').style.display = xtb ? '' : 'none';

    btn.style.display = 'none';
    content.style.display = '';
    displayAtomDescriptors(0);
  } catch (e) {
    console.error('Local descriptor fetch failed:', e);
    errorEl.textContent = e.message || 'ローカル記述子の取得に失敗しました';
    errorEl.style.display = 'block';
  } finally {
    spinner.style.display = 'none';
    btn.disabled = false;
  }
}

async function updateStructureSvg(smiles, highlightAtom) {
  try {
    let url = `${BACKEND_API}/api/compound/svg?smiles=${encodeURIComponent(smiles)}&addIndices=true`;
    if (highlightAtom != null) {
      url += `&highlight=${highlightAtom}`;
    }
    const res = await fetch(url);
    if (!res.ok) return;
    const data = await res.json();
    const svg = data.structure_svg || '';
    if (!svg) return;

    const structureEl = document.getElementById('structureSvg');
    structureEl.innerHTML = svg;
    attachSvgClickHandlers();
  } catch (e) {
    console.error('SVG update failed:', e);
  }
}

function attachSvgClickHandlers() {
  const structureEl = document.getElementById('structureSvg');
  const ellipses = structureEl.querySelectorAll('ellipse');
  ellipses.forEach(el => {
    const cls = el.getAttribute('class') || '';
    const match = cls.match(/atom-(\d+)/);
    if (match) {
      el.addEventListener('click', () => {
        const atomIdx = parseInt(match[1], 10);
        if (localDescriptorData) {
          const selector = document.getElementById('atomSelector');
          selector.value = atomIdx;
          displayAtomDescriptors(atomIdx);
        }
      });
    }
  });
}

function displayAtomDescriptors(index) {
  if (!localDescriptorData) return;
  const idx = parseInt(index, 10);
  const atom = localDescriptorData.atoms[idx];
  if (!atom) return;

  updateStructureSvg(currentSmiles, idx);

  const fmt = (v) => v != null ? v : '-';

  document.getElementById('localSasaArea').textContent = fmt(atom.sasa_area);
  document.getElementById('localDispArea').textContent = fmt(atom.disp_area);
  document.getElementById('localPInt').textContent = fmt(atom.p_int);
  document.getElementById('localPMin').textContent = fmt(atom.p_min);
  document.getElementById('localPMax').textContent = fmt(atom.p_max);
  document.getElementById('localBV').textContent =
    atom.fraction_buried_volume != null ? (atom.fraction_buried_volume * 100).toFixed(1) : '-';
  document.getElementById('localCharge').textContent = fmt(atom.charge);
  document.getElementById('localFukuiPlus').textContent = fmt(atom.fukui_plus);
  document.getElementById('localFukuiMinus').textContent = fmt(atom.fukui_minus);

  // Sterimol: filter bonds involving this atom
  const relatedBonds = localDescriptorData.bonds.filter(
    b => b.atom1 === idx || b.atom2 === idx
  );

  const sterimolSection = document.getElementById('sterimolSection');
  const tbody = document.getElementById('sterimolBody');
  tbody.innerHTML = '';

  if (relatedBonds.length > 0) {
    sterimolSection.style.display = '';
    relatedBonds.forEach(b => {
      const tr = document.createElement('tr');
      tr.innerHTML = `<td>${b.element1}${b.atom1}-${b.element2}${b.atom2}</td>` +
        `<td>${b.L != null ? b.L : '-'}</td>` +
        `<td>${b.B1 != null ? b.B1 : '-'}</td>` +
        `<td>${b.B5 != null ? b.B5 : '-'}</td>`;
      tbody.appendChild(tr);
    });
  } else {
    sterimolSection.style.display = 'none';
  }
}

function downloadLocalDescriptorsCSV() {
  if (!localDescriptorData) return;

  // Atoms CSV
  const atomHeaders = ['index', 'element', 'sasa_area', 'disp_area', 'p_int', 'p_min', 'p_max',
    'buried_volume', 'free_volume', 'fraction_buried_volume',
    'charge', 'fukui_plus', 'fukui_minus', 'fukui_radical'];
  let csv = 'Atoms\n' + atomHeaders.join(',') + '\n';
  localDescriptorData.atoms.forEach(a => {
    csv += atomHeaders.map(h => a[h] != null ? a[h] : '').join(',') + '\n';
  });

  // Bonds CSV
  csv += '\nBonds\n';
  csv += 'atom1,element1,atom2,element2,L,B1,B5\n';
  localDescriptorData.bonds.forEach(b => {
    csv += [b.atom1, b.element1, b.atom2, b.element2,
      b.L != null ? b.L : '', b.B1 != null ? b.B1 : '', b.B5 != null ? b.B5 : ''].join(',') + '\n';
  });

  const blob = new Blob([csv], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'local_descriptors.csv';
  a.click();
  URL.revokeObjectURL(url);
}
