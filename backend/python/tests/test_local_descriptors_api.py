"""Tests for /api/local-descriptors endpoint."""

import pytest


@pytest.mark.anyio
class TestLocalDescriptorsAPI:
    """Tests for the local (per-atom/per-bond) descriptors endpoint."""

    async def test_valid_smiles_returns_200(self, client):
        resp = await client.get("/api/local-descriptors", params={"smiles": "CCO"})
        assert resp.status_code == 200

    async def test_response_contains_atoms_and_bonds(self, client):
        resp = await client.get("/api/local-descriptors", params={"smiles": "CCO"})
        data = resp.json()
        assert "atoms" in data
        assert "bonds" in data
        assert isinstance(data["atoms"], list)
        assert isinstance(data["bonds"], list)

    async def test_atom_fields(self, client):
        resp = await client.get("/api/local-descriptors", params={"smiles": "CCO"})
        atoms = resp.json()["atoms"]
        assert len(atoms) > 0
        atom = atoms[0]
        required_fields = ["index", "element", "sasa_area", "disp_area", "p_int", "p_min", "p_max"]
        for field in required_fields:
            assert field in atom, f"Missing field: {field}"

    async def test_atom_indices_sequential(self, client):
        resp = await client.get("/api/local-descriptors", params={"smiles": "CCO"})
        atoms = resp.json()["atoms"]
        indices = [a["index"] for a in atoms]
        assert indices == list(range(len(atoms)))

    async def test_bond_fields(self, client):
        resp = await client.get("/api/local-descriptors", params={"smiles": "CCO"})
        bonds = resp.json()["bonds"]
        assert len(bonds) > 0
        bond = bonds[0]
        required_fields = ["atom1", "atom2", "element1", "element2", "L", "B1", "B5"]
        for field in required_fields:
            assert field in bond, f"Missing field: {field}"

    async def test_charge_method_present(self, client):
        resp = await client.get("/api/local-descriptors", params={"smiles": "CCO"})
        data = resp.json()
        assert "charge_method" in data

    async def test_invalid_smiles_returns_400(self, client):
        resp = await client.get("/api/local-descriptors", params={"smiles": "INVALID_XYZ"})
        assert resp.status_code == 400
        assert "detail" in resp.json()

    async def test_missing_smiles_returns_422(self, client):
        resp = await client.get("/api/local-descriptors")
        assert resp.status_code == 422
