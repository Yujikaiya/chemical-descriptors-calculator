const PUBCHEM_API = 'https://pubchem.ncbi.nlm.nih.gov/rest/pug';
const BACKEND_API = window.BACKEND_API || '';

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

  try {
    // Step 1: Get CID from PubChem
    const cidRes = await fetch(
      `${PUBCHEM_API}/compound/name/${encodeURIComponent(query)}/cids/JSON`
    );
    if (!cidRes.ok) throw new Error('化合物が見つかりませんでした');
    const cidData = await cidRes.json();
    const cid = cidData.IdentifierList.CID[0];
    if (!cid || cid === 0) throw new Error('化合物が見つかりませんでした');

    // Step 2: Get properties from PubChem
    const props = 'CanonicalSMILES,IsomericSMILES,MolecularFormula,MolecularWeight,IUPACName';
    const propRes = await fetch(
      `${PUBCHEM_API}/compound/cid/${cid}/property/${props}/JSON`
    );
    if (!propRes.ok) throw new Error('化合物情報の取得に失敗しました');
    const propData = await propRes.json();
    const p = propData.PropertyTable.Properties[0];

    // Step 3: Get synonyms from PubChem
    let name = query;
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

    // Extract SMILES (PubChem may return as CanonicalSMILES or SMILES)
    const smiles = p.CanonicalSMILES || p.SMILES || '';
    const isoSmiles = p.IsomericSMILES || p.ConnectivitySMILES || '';

    // Step 4: Get SVG from backend (RDKit)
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

    // Populate UI
    document.getElementById('compoundName').textContent = name;
    document.getElementById('cidInfo').innerHTML =
      `PubChem CID: <a href="https://pubchem.ncbi.nlm.nih.gov/compound/${cid}" target="_blank" rel="noopener">${cid}</a>`;
    document.getElementById('smiles').textContent = smiles;
    document.getElementById('isoSmiles').textContent = isoSmiles;
    document.getElementById('isoSmilesRow').style.display =
      (isoSmiles && isoSmiles !== smiles) ? '' : 'none';
    document.getElementById('formula').textContent = p.MolecularFormula;
    document.getElementById('mw').textContent = p.MolecularWeight;
    document.getElementById('iupac').textContent = p.IUPACName || '-';

    // Insert structure: RDKit SVG or PubChem PNG fallback
    const structureEl = document.getElementById('structureSvg');
    if (structureSvg) {
      structureEl.innerHTML = structureSvg;
    } else {
      structureEl.innerHTML =
        `<img src="${PUBCHEM_API}/compound/cid/${cid}/PNG?image_size=400x400" alt="2D Structure" style="max-width:100%;height:auto;">`;
    }

    resultEl.style.display = 'block';

    // Step 5: Fetch Morfeus descriptors (async, non-blocking)
    if (smiles) {
      fetchDescriptors(smiles);
    }
  } catch (err) {
    showError(err.message || '検索中にエラーが発生しました');
  } finally {
    spinnerEl.style.display = 'none';
    btn.disabled = false;
  }
}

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
