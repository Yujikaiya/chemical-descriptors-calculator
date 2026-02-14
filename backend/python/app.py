from fastapi import FastAPI, Query
from fastapi.responses import JSONResponse
from rdkit import Chem
from rdkit.Chem import AllChem
from morfeus import SASA, Dispersion
import numpy as np
import traceback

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
