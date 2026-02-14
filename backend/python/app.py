from fastapi import FastAPI, Query
from fastapi.responses import JSONResponse
from rdkit import Chem
from rdkit.Chem import AllChem, Descriptors
from morfeus import SASA, Dispersion, BuriedVolume, Sterimol
import numpy as np
import traceback

try:
    from xtb.interface import Calculator, Param, Environment
    XTB_AVAILABLE = True
except ImportError:
    XTB_AVAILABLE = False

app = FastAPI()


def smiles_to_coordinates(smiles: str):
    """Convert SMILES to 3D coordinates using RDKit."""
    mol = Chem.MolFromSmiles(smiles)
    if mol is None:
        raise ValueError("Invalid SMILES string")

    mol = Chem.AddHs(mol)

    result = AllChem.EmbedMolecule(mol, AllChem.ETKDGv3())
    if result != 0:
        raise ValueError("Failed to generate 3D coordinates")

    AllChem.MMFFOptimizeMolecule(mol)

    conf = mol.GetConformer()
    elements = [atom.GetSymbol() for atom in mol.GetAtoms()]
    coordinates = np.array([list(conf.GetAtomPosition(i)) for i in range(mol.GetNumAtoms())])

    return elements, coordinates


@app.get("/api/descriptors")
def compute_descriptors(smiles: str = Query(..., description="SMILES string")):
    try:
        elements, coordinates = smiles_to_coordinates(smiles)

        # SASA calculation
        sasa = SASA(elements, coordinates)
        sasa_area = round(sasa.area, 2)
        sasa_volume = round(sasa.volume, 2)

        # Dispersion calculation
        disp = Dispersion(elements, coordinates)
        p_int = round(disp.p_int, 2)

        return {
            "smiles": smiles,
            "descriptors": {
                "sasa_area": sasa_area,
                "sasa_volume": sasa_volume,
                "p_int": p_int,
            },
        }
    except ValueError as e:
        return JSONResponse(status_code=400, content={"detail": str(e)})
    except Exception as e:
        traceback.print_exc()
        return JSONResponse(status_code=500, content={"detail": f"Calculation error: {str(e)}"})


@app.get("/api/local-descriptors")
def compute_local_descriptors(smiles: str = Query(..., description="SMILES string")):
    try:
        elements, coordinates = smiles_to_coordinates(smiles)
        mol = Chem.MolFromSmiles(smiles)
        mol = Chem.AddHs(mol)
        n_atoms = len(elements)

        # SASA calculation
        sasa = SASA(elements, coordinates)

        # Dispersion calculation
        disp = Dispersion(elements, coordinates)

        # Charge and Fukui calculations
        charges = None
        fukui_plus = None
        fukui_minus = None
        fukui_radical = None
        xtb_available = XTB_AVAILABLE
        charge_method = None

        if XTB_AVAILABLE:
            try:
                from xtb.utils import get_method
                numbers = np.array([Chem.GetPeriodicTable().GetAtomicNumber(e) for e in elements])
                positions = coordinates * 1.8897259886  # Angstrom to Bohr
                env = Environment()
                calc = Calculator(Param.GFN2xTB, numbers, positions)
                res = calc.singlepoint()
                charges = res.get_charges()
                charge_method = "GFN2-xTB"

                # Fukui indices: f+ = q(N) - q(N+1), f- = q(N-1) - q(N), f0 = (q(N-1) - q(N+1))/2
                calc_plus = Calculator(Param.GFN2xTB, numbers, positions, charge=-1)
                res_plus = calc_plus.singlepoint()
                charges_anion = res_plus.get_charges()

                calc_minus = Calculator(Param.GFN2xTB, numbers, positions, charge=1)
                res_minus = calc_minus.singlepoint()
                charges_cation = res_minus.get_charges()

                fukui_plus = charges - charges_anion  # nucleophilic attack
                fukui_minus = charges_cation - charges  # electrophilic attack
                fukui_radical = (charges_cation - charges_anion) / 2.0
            except Exception:
                traceback.print_exc()
                xtb_available = False

        # Fallback: Gasteiger charges from RDKit when xTB is not available
        if charges is None:
            try:
                AllChem.ComputeGasteigerCharges(mol)
                charges = np.array([
                    float(mol.GetAtomWithIdx(i).GetDoubleProp('_GasteigerCharge'))
                    for i in range(n_atoms)
                ])
                # Replace NaN/Inf with None later
                charge_method = "Gasteiger"
            except Exception:
                traceback.print_exc()

        # Build per-atom data (morfeus uses 1-based indexing)
        atoms = []
        for i in range(n_atoms):
            mi = i + 1  # morfeus 1-based index
            atom_data = {
                "index": i,
                "element": elements[i],
                "sasa_area": round(float(sasa.atom_areas[mi]), 2),
                "disp_area": round(float(disp.atom_areas[mi]), 2),
                "p_int": round(float(disp.atom_p_int[mi]), 2),
                "p_min": round(float(disp.atom_p_min[mi]), 2),
                "p_max": round(float(disp.atom_p_max[mi]), 2),
            }

            # Buried Volume
            try:
                bv = BuriedVolume(elements, coordinates, mi)
                atom_data["buried_volume"] = round(float(bv.buried_volume), 2)
                atom_data["free_volume"] = round(float(bv.free_volume), 2)
                atom_data["fraction_buried_volume"] = round(float(bv.fraction_buried_volume), 4)
            except Exception:
                atom_data["buried_volume"] = None
                atom_data["free_volume"] = None
                atom_data["fraction_buried_volume"] = None

            # Charge values
            if charges is not None and np.isfinite(charges[i]):
                atom_data["charge"] = round(float(charges[i]), 4)
            else:
                atom_data["charge"] = None
            atom_data["fukui_plus"] = round(float(fukui_plus[i]), 4) if fukui_plus is not None else None
            atom_data["fukui_minus"] = round(float(fukui_minus[i]), 4) if fukui_minus is not None else None
            atom_data["fukui_radical"] = round(float(fukui_radical[i]), 4) if fukui_radical is not None else None

            atoms.append(atom_data)

        # Build per-bond data with Sterimol (morfeus uses 1-based indexing)
        bonds = []
        for bond in mol.GetBonds():
            i = bond.GetBeginAtomIdx()
            j = bond.GetEndAtomIdx()
            try:
                sterimol = Sterimol(elements, coordinates, i + 1, j + 1)
                bonds.append({
                    "atom1": i,
                    "atom2": j,
                    "element1": elements[i],
                    "element2": elements[j],
                    "L": round(float(sterimol.L_value), 2),
                    "B1": round(float(sterimol.B_1_value), 2),
                    "B5": round(float(sterimol.B_5_value), 2),
                })
            except Exception:
                bonds.append({
                    "atom1": i,
                    "atom2": j,
                    "element1": elements[i],
                    "element2": elements[j],
                    "L": None,
                    "B1": None,
                    "B5": None,
                })

        return {
            "smiles": smiles,
            "atoms": atoms,
            "bonds": bonds,
            "xtb_available": xtb_available,
            "charge_method": charge_method,
        }
    except ValueError as e:
        return JSONResponse(status_code=400, content={"detail": str(e)})
    except Exception as e:
        traceback.print_exc()
        return JSONResponse(status_code=500, content={"detail": f"Calculation error: {str(e)}"})
