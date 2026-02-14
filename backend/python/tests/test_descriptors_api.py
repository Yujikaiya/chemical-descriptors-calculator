"""Tests for /api/descriptors endpoint."""

import pytest


@pytest.mark.anyio
class TestDescriptorsAPI:
    """Tests for the global descriptors endpoint."""

    async def test_valid_smiles_returns_200(self, client):
        resp = await client.get("/api/descriptors", params={"smiles": "CCO"})
        assert resp.status_code == 200

    async def test_response_contains_descriptors(self, client):
        resp = await client.get("/api/descriptors", params={"smiles": "CCO"})
        data = resp.json()
        assert "descriptors" in data
        desc = data["descriptors"]
        assert "sasa_area" in desc
        assert "sasa_volume" in desc
        assert "p_int" in desc

    async def test_descriptor_values_positive(self, client):
        resp = await client.get("/api/descriptors", params={"smiles": "CCO"})
        desc = resp.json()["descriptors"]
        assert desc["sasa_area"] > 0
        assert desc["sasa_volume"] > 0
        assert desc["p_int"] > 0

    async def test_response_contains_smiles(self, client):
        resp = await client.get("/api/descriptors", params={"smiles": "CCO"})
        data = resp.json()
        assert data["smiles"] == "CCO"

    async def test_invalid_smiles_returns_400(self, client):
        resp = await client.get("/api/descriptors", params={"smiles": "INVALID_XYZ"})
        assert resp.status_code == 400
        assert "detail" in resp.json()

    async def test_missing_smiles_returns_422(self, client):
        resp = await client.get("/api/descriptors")
        assert resp.status_code == 422
